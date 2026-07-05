from pathlib import Path

import chevron

from app.core.config import settings
from app.enums.notification import NotificationChannel


class TemplateRenderer:
    def __init__(self, template_dir: Path | None = None, default_locale: str | None = None):
        self.template_dir = Path(template_dir or settings.template_dir)
        self.default_locale = default_locale or settings.default_locale

    def render_sms(self, template_key: str, locale: str, variables: dict) -> str:
        return self._render(template_key, locale, "sms.mustache", variables)

    def render_email(self, template_key: str, locale: str, variables: dict) -> tuple[str, str, str | None]:
        subject = self._render(template_key, locale, "email.subject.mustache", variables)
        text = self._render(template_key, locale, "email.text.mustache", variables)
        html = self._render_optional(template_key, locale, "email.html.mustache", variables)
        return subject, text, html

    def render_channel(
        self,
        channel: NotificationChannel,
        template_key: str,
        locale: str,
        variables: dict,
    ) -> tuple[str | None, str, str | None]:
        if channel == NotificationChannel.EMAIL:
            return self.render_email(template_key, locale, variables)
        return None, self.render_sms(template_key, locale, variables), None

    def _render(self, template_key: str, locale: str, suffix: str, variables: dict) -> str:
        path = self._find_template(template_key, locale, suffix)
        return chevron.render(path.read_text(encoding="utf-8"), variables)

    def _render_optional(self, template_key: str, locale: str, suffix: str, variables: dict) -> str | None:
        path = self._find_template(template_key, locale, suffix, required=False)
        if not path:
            return None
        return chevron.render(path.read_text(encoding="utf-8"), variables)

    def _find_template(self, template_key: str, locale: str, suffix: str, required: bool = True) -> Path | None:
        candidates = [
            self.template_dir / locale / f"{template_key}.{suffix}",
            self.template_dir / self.default_locale / f"{template_key}.{suffix}",
        ]
        for path in candidates:
            if path.exists():
                return path
        if required:
            tried = ", ".join(str(path) for path in candidates)
            raise FileNotFoundError(f"Template not found for {template_key}.{suffix}; tried {tried}")
        return None
