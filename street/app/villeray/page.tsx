import Viewer from "./Viewer";
export const metadata = {
  title: "Montréal 3D · Villeray",
  description:
    "Découvrez le relief, les arbres et l’architecture de Villeray grâce aux données ouvertes de la Ville.",
};
export default function Page() {
  return <Viewer />;
}
