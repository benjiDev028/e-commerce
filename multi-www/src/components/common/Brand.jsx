import { cn } from "../../utils/cn";

// Import des assets pour qu'ils soient traités par Vite
import logoNoir from "../../assets/brand/benji-noir-logo.png";
import logoBlanc from "../../assets/brand/benji-blanc-logo.png";
import logoMarron from "../../assets/brand/benji-marron-logo.png";
import logoJaune from "../../assets/brand/benji-jaune-logo.png";
import symbolNoir from "../../assets/brand/icone-z-noi.png";
import symbolBlanc from "../../assets/brand/icone-z-blan.png";
import symbolMarron from "../../assets/brand/icone-z-marron.png";
import symbolJaune from "../../assets/brand/icone-z-jaune.png";

/**
 * Composant Brand — logo Zariha avec variantes de couleur.
 *
 * @param {Object} props
 * @param {'logo'|'symbol'} props.type - 'logo' = mot-symbole complet "Zariha", 'symbol' = Z seul
 * @param {'noir'|'blanc'|'marron'|'jaune'} props.variant - variante couleur
 * @param {'sm'|'md'|'lg'|'xl'|number} props.size - taille (hauteur en px ou taille nommée)
 * @param {string} props.className - classes Tailwind additionnelles
 * @param {string} props.alt - texte alternatif
 * @param {string} props.href - si fourni, enveloppe dans un <Link>
 * @param {Object} props.style - styles inline additionnels
 */
export default function Brand({
  type = "logo",
  variant = "noir",
  size = "md",
  className = "",
  alt,
  href,
  style,
  ...rest
}) {
  // Mapping taille → hauteur en pixels (ajusté pour le ratio 2481×3508)
  const sizeMap = {
    xs: 40,
    sm: 56,
    md: 72,
    lg: 112,
    xl: 144,
  };
  const height = typeof size === "number" ? size : sizeMap[size] ?? sizeMap.md;

  // Mapping des assets importés
  const assetMap = {
    logo: {
      noir: logoNoir,
      blanc: logoBlanc,
      marron: logoMarron,
      jaune: logoJaune,
    },
    symbol: {
      noir: symbolNoir,
      blanc: symbolBlanc,
      marron: symbolMarron,
      jaune: symbolJaune,
    },
  };

  const src = assetMap[type]?.[variant] ?? assetMap.logo.noir;

  // Alt text par défaut
  const defaultAlt = type === "logo" ? "Zariha" : "Zariha — symbole Z";
  const finalAlt = alt ?? defaultAlt;

  const imgStyle = {
    height,
    width: "auto",
    display: "block",
    ...style,
  };

  const content = (
    <img
      src={src}
      alt={finalAlt}
      style={imgStyle}
      className={cn("brand-img", className)}
      {...rest}
    />
  );

  if (href) {
    return (
      <a href={href} className="inline-flex" aria-label={finalAlt}>
        {content}
      </a>
    );
  }

  return content;
}

/**
 * Variantes pré-configurées pour usage courant
 */
export const BrandLogo = (props) => <Brand type="logo" {...props} />;
export const BrandSymbol = (props) => <Brand type="symbol" {...props} />;

// Raccourcis par contexte
export const NavbarBrand = (props) => (
  <Brand type="logo" variant="marron" size="md" {...props} />
);
export const FooterBrand = (props) => (
  <BrandSymbol variant="blanc" size="lg" {...props} />
);
export const AuthHeroBrand = (props) => (
  <Brand type="logo" variant="blanc" size="xl" {...props} />
);
export const AuthCardBrand = (props) => (
  <Brand type="logo" variant="noir" size="lg" {...props} />
);
export const SidebarBrand = (props) => (
  <BrandSymbol variant="noir" size="md" {...props} />
);
export const CheckoutBrand = (props) => (
  <BrandSymbol variant="noir" size="md" {...props} />
);
export const OnboardingBrand = (props) => (
  <BrandSymbol variant="noir" size="md" {...props} />
);