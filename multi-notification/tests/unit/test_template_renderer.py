from pathlib import Path

from app.services.template_renderer import TemplateRenderer


def test_renders_sms_template(tmp_path: Path):
    template_dir = tmp_path / "templates"
    locale_dir = template_dir / "fr"
    locale_dir.mkdir(parents=True)
    (locale_dir / "welcome.sms.mustache").write_text("Bonjour {{first_name}}", encoding="utf-8")

    renderer = TemplateRenderer(template_dir=template_dir, default_locale="fr")

    assert renderer.render_sms("welcome", "fr", {"first_name": "Daniel"}) == "Bonjour Daniel"


def test_falls_back_to_default_locale(tmp_path: Path):
    template_dir = tmp_path / "templates"
    locale_dir = template_dir / "fr"
    locale_dir.mkdir(parents=True)
    (locale_dir / "welcome.sms.mustache").write_text("Bonjour {{first_name}}", encoding="utf-8")

    renderer = TemplateRenderer(template_dir=template_dir, default_locale="fr")

    assert renderer.render_sms("welcome", "en", {"first_name": "Daniel"}) == "Bonjour Daniel"


def test_renders_order_created_with_items():
    renderer = TemplateRenderer()

    subject, text, html = renderer.render_email(
        "order_created",
        "fr",
        {
            "customer_name": "Daniel",
            "order_number": "ABC123",
            "order_id": "abc123-full-id",
            "tenant_name": "Boutique Test",
            "total": "42.00",
            "currency": "CAD",
            "has_items": True,
            "items": [
                {
                    "product_name": "T-shirt noir",
                    "image_url": "http://localhost:9002/uploads/tshirt.jpg",
                    "has_image": True,
                    "qty": 2,
                    "unit_price": "21.00",
                    "line_total": "42.00",
                }
            ],
        },
    )

    assert "ABC123" in subject
    assert "T-shirt noir" in text
    assert html is not None
    assert "T-shirt noir" in html
    assert "http://localhost:9002/uploads/tshirt.jpg" in html


def test_renders_tenant_status_changed_template():
    renderer = TemplateRenderer()

    subject, text, html = renderer.render_email(
        "tenant_status_changed",
        "fr",
        {
            "owner_name": "Daniel",
            "tenant_name": "Boutique Test",
            "status_label": "activee",
            "is_active": True,
            "is_suspended": False,
            "is_deleted": False,
        },
    )

    assert "boutique" in subject.lower()
    assert "Boutique Test" in text
    assert html is not None
    assert "Boutique Test" in html
