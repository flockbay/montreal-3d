import { openingScript } from "./villeray/keepsake";
import "./style.css";
export const metadata = {
  title: "Montréal 3D",
  description:
    "Explore Montréal in 3D, starting in Villeray. Fly over the neighbourhood or walk its streets.",
  robots: { index: false, follow: false },
};
export const viewport = { viewportFit: "cover" };
// What the view needs before anything else, asked for while its code is still on the way, which
// goes first: reading the files begins as they arrive.
const first = ["district", "shops", "parks", "homes", "patterns", "roofs"];
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: openingScript }} />
        {first.map((name) => (
          <link
            key={name}
            rel="preload"
            as="fetch"
            fetchPriority="low"
            crossOrigin="anonymous"
            href={`/district/${name}.bin`}
          />
        ))}
      </head>
      <body>{children}</body>
    </html>
  );
}
