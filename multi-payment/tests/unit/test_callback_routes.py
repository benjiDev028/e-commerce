"""Callbacks MaishaPay : l'adresse avec « / » final ne doit pas rediriger (307 → 404 côté client)."""
from app.api.payment_router import router


def test_callbacks_accept_trailing_slash():
    paths = {(r.path, m) for r in router.routes for m in r.methods}
    for path, method in [
        ("/v1/payments/callback/card", "GET"),
        ("/v1/payments/callback/card/", "GET"),
        ("/v1/payments/callback/mobile-money", "POST"),
        ("/v1/payments/callback/mobile-money/", "POST"),
    ]:
        assert (path, method) in paths, path
