import { Navbar } from "../components/common/Navbar";

export default function Header({ variant, links }) {
  return <Navbar variant={variant} links={links} />;
}
