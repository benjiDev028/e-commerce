#!/usr/bin/env python3
"""Test de bout en bout des paiements sur le QA, contre la vraie sandbox MaishaPay.

    python3 scripts/qa_payment_e2e.py

Pour chaque cas : panier → commande → paiement → suivi du statut (callback MaishaPay
ou réconciliation). Uniquement sur le QA (ports 91xx) avec le compte client de test.
"""
import subprocess
import sys
import time

import requests

HOST = "217.77.6.90"
U = {"user": 9100, "catalog": 9102, "cart": 9103, "payment": 9106}
CLIENT, PASSWORD = "client@zariha-qa.cd", "ZarihaQA-2026!"
PRODUCT = "Panneau solaire monocristallin"     # USD, sans couleur
ADDRESS = {"label": "Grace Mbuyi", "street": "12 avenue du Commerce", "city": "Kinshasa",
           "postal_code": "00000", "province": "Kinshasa", "country_code": "CD"}

CASES = [
    # (nom, méthode, téléphone, opérateur, résultat attendu[, moment])
    ("Mobile Money Airtel (099…)", "MOBILE_MONEY", "+243991234567", "airtel", "PAID"),
    ("Mobile Money Orange (089…)", "MOBILE_MONEY", "+243891234567", "orange", "PAID"),
    ("Mobile Money M-Pesa (081…)", "MOBILE_MONEY", "+243812345678", "mpesa", "?"),
    ("Carte Visa", "CARD", "+243812345678", None, "page de paiement"),
    ("Opérateur ne correspondant pas au numéro", "MOBILE_MONEY", "+243991234567", "orange", "refus 422"),
    ("Livraison — lien Mobile Money Airtel", "MOBILE_MONEY", "+243991234567", "airtel", "PAID", "PAY_ON_DELIVERY"),
    ("Livraison — lien carte Visa", "CARD", "+243812345678", None, "page de paiement", "PAY_ON_DELIVERY"),
]


def link_token(order_id: str) -> str:
    """Le jeton du lien n'est envoyé que par e-mail : lu dans la base QA (jamais la prod)."""
    sql = f"SELECT payment_link_token FROM payments WHERE order_id = '{order_id}'"
    return subprocess.run(
        ["ssh", f"root@{HOST}", f'docker exec multi_qa_postgres_payment psql -U multi -d multi_payment -Atc "{sql}"'],
        check=True, capture_output=True, text=True).stdout.strip()


def follow_link(order_id: str) -> None:
    token = link_token(order_id)
    page = requests.get(url("payment", f"/v1/payments/paiement/{token}"), timeout=30)
    data = page.json()
    print(f"  page /paiement : {page.status_code} — moyen {data.get('payment_method')}, statut {data.get('status')}")
    if data.get("payment_method") == "CARD":
        print(f"  page de paiement carte : {data.get('payment_page_url') or 'ABSENTE (échec : ' + str(data.get('payment_page_failed')) + ')'}")
        return
    init = requests.post(url("payment", f"/v1/payments/paiement/{token}/initiate"), timeout=90)
    print(f"  clic « Payer » : {init.status_code} {init.text[:160]}")
    status = init.json().get("status") if init.ok else None
    for _ in range(12):
        if status not in ("PENDING", "UNPAID"):
            break
        time.sleep(10)
        status = requests.get(url("payment", f"/v1/payments/paiement/{token}"), timeout=30).json().get("status")
    print(f"  statut final : {status}")


def url(svc, path):
    return f"http://{HOST}:{U[svc]}{path}"


def main():
    r = requests.post(url("user", "/v1/auth/login"), data={"username": CLIENT, "password": PASSWORD}, timeout=20)
    r.raise_for_status()
    auth = {"Authorization": f"Bearer {r.json()['access_token']}"}

    products = requests.get(url("catalog", "/v1/products"), params={"q": "Panneau", "limit": 5}, timeout=20).json()["data"]
    product = next(p for p in products if p["title"] == PRODUCT)

    for name, method, phone, operator, expected, *rest in CASES:
        timing = rest[0] if rest else "PAY_NOW"
        print(f"\n▶ {name} — attendu : {expected}")
        # Variante encore en stock (chaque commande en consomme une unité)
        detail = requests.get(url("catalog", f"/v1/products/{product['id']}"), timeout=20).json()
        variant = max(detail["variants"], key=lambda v: v["stock"])
        requests.post(url("cart", "/cart"), headers=auth, timeout=20)      # panier actif (créé au besoin)
        requests.post(url("cart", "/cart/items"), headers=auth, timeout=20, json={
            "product_id": product["id"], "qty": 1, "variant_id": variant["id"],
            "selected_attributes": variant["attrs"]}).raise_for_status()
        pm = {"method": method.lower(), "operator": operator, "phone": phone} if method == "MOBILE_MONEY" \
            else {"method": "card", "card_type": "visa", "phone": phone}
        co = requests.post(url("cart", "/cart/checkout"), headers=auth, timeout=60, json={
            "delivery_method": "HOME", "address_snapshot": ADDRESS, "payment_method": pm, "payment_timing": timing,
            "customer_snapshot": {"first_name": "Grace", "last_name": "Mbuyi", "email": CLIENT}})
        if co.status_code >= 300:
            print(f"  commande refusée : {co.status_code} {co.text[:200]}")
            continue
        order = co.json()["orders"][0]
        pay = requests.post(url("payment", "/v1/payments"), headers=auth, timeout=90, json={
            "order_id": order["order_id"], "payment_method": method, "payment_timing": timing,
            "phone_number": phone, "operator": operator, "card_type": "visa" if method == "CARD" else None,
            "customer_email": CLIENT, "customer_name": "Grace Mbuyi",
            "customer_address": ADDRESS["street"], "customer_city": ADDRESS["city"]})
        print(f"  commande {order.get('order_code')} — initiation : {pay.status_code}")
        if pay.status_code >= 300:
            print(f"  réponse : {pay.text[:300]}")
            continue
        body = pay.json()
        if timing == "PAY_ON_DELIVERY":
            follow_link(order["order_id"])
            continue
        if body.get("payment_page_url"):
            print(f"  page de paiement carte : {body['payment_page_url']}")
        status = body.get("status")
        for _ in range(12):                       # suivi ~2 min (callback ou réconciliation)
            if status not in ("PENDING", "UNPAID"):
                break
            time.sleep(10)
            status = requests.get(url("payment", f"/v1/payments/order/{order['order_id']}"),
                                  headers=auth, timeout=30).json().get("status")
        print(f"  statut final : {status}")


if __name__ == "__main__":
    sys.exit(main())
