import "./style.css";
export const metadata = {
  title: "Rue Drolet · Villeray in 3D",
  description:
    "Walk a Montréal block between Faillon and De Castelnau. Explore both sides of Rue Drolet in 3D.",
  robots: { index: false, follow: false },
};
export const viewport = { viewportFit: "cover" };
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
