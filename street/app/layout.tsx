import { openingScript } from "./villeray/keepsake";
import { earlyScript } from "./villeray/opening";
import "./style.css";
export const metadata = {
  title: "Montréal 3D",
  description:
    "Explore Montréal in 3D, starting in Villeray. Fly over the neighbourhood or walk its streets.",
  robots: { index: false, follow: false },
};
export const viewport = { viewportFit: "cover" };
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: openingScript }} />
        <script dangerouslySetInnerHTML={{ __html: earlyScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
