interface LogoProps {
  size?: number;
  title?: string;
}

/** The Babarify app icon: a white download arrow on a blue tile (public/logo.png, from assets/brand/bdm-app-icon.png). */
export function Logo({ size = 32, title = "Babarify Download Manager" }: LogoProps) {
  return <img src="/logo.png" width={size} height={size} alt={title} draggable={false} className="logo-img" />;
}

export const TAGLINE = "Faster Downloads. More Possibilities.";
