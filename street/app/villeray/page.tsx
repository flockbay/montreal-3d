import Viewer from "./Viewer";
export const metadata = {
  title: "Villeray · Montréal in 3D",
  description:
    "Explore the terrain, trees and architecture of Villeray with open municipal data.",
};
export default function Page() {
  return <Viewer />;
}
