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
