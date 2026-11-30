"""Limite de requêtes par IP (anti-spam), en mémoire de chaque worker.

Usage : `dependencies=[Depends(RateLimit(10, 60))]` sur une route (10 requêtes / 60 s / IP).
Limites larges : en RDC, beaucoup de clients mobiles partagent la même IP opérateur.
"""
import ipaddress
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status

TOO_MANY = "Trop de tentatives. Patientez quelques minutes puis réessayez."


def client_ip(request: Request) -> str:
    """IP du client. Derrière le nginx du site, l'IP réelle est dans X-Real-IP :
    on ne la lit que si la requête vient d'un réseau privé (le proxy) — envoyée
    directement depuis Internet, elle serait falsifiable."""
    peer = request.client.host if request.client else ""
    try:
        from_proxy = ipaddress.ip_address(peer).is_private
    except ValueError:
        from_proxy = False
    real_ip = request.headers.get("x-real-ip", "").strip()
    return real_ip if from_proxy and real_ip else (peer or "inconnu")


class RateLimit:
    def __init__(self, times: int, seconds: int):
        self.times = times
        self.seconds = seconds
        self._hits: dict[str, deque] = defaultdict(deque)

    def __call__(self, request: Request) -> None:
        now = time.monotonic()
        hits = self._hits[client_ip(request)]
        while hits and hits[0] <= now - self.seconds:
            hits.popleft()
        if len(hits) >= self.times:
            raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=TOO_MANY)
        hits.append(now)
        if len(self._hits) > 10_000:  # IP inactives : mémoire bornée
            for ip in [ip for ip, h in self._hits.items() if not h or h[-1] <= now - self.seconds]:
                del self._hits[ip]
