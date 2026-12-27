import { openingScript } from "./villeray/keepsake";
import { earlyScript } from "./villeray/opening";
import "./style.css";
export const metadata = {
  title: "Montréal 3D",
  description:
    "Explorez Montréal en 3D à pied, à vélo ou en voiture. Survolez la ville ou partez de Villeray.",
  alternates: { canonical: "https://montreal3d.org/" },
  robots: { index: false, follow: false },
};
export const viewport = { viewportFit: "cover" };
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: openingScript }} />
        <script dangerouslySetInnerHTML={{ __html: earlyScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
