import ipaddress

from slowapi import Limiter
from starlette.requests import Request


def client_ip(request: Request) -> str:
    """IP du client. Derrière le nginx du site, l'IP réelle est dans X-Real-IP :
    on ne la lit que si la requête vient d'un réseau privé (le proxy) — envoyée
    directement depuis Internet, elle serait falsifiable. Sans cela, toutes les
    requêtes passées par nginx partageraient une seule limite."""
    peer = request.client.host if request.client else ""
    try:
        from_proxy = ipaddress.ip_address(peer).is_private
    except ValueError:
        from_proxy = False
    real_ip = request.headers.get("x-real-ip", "").strip()
    return real_ip if from_proxy and real_ip else (peer or "inconnu")


limiter = Limiter(key_func=client_ip)
