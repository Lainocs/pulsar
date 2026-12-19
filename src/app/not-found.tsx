import Link from "next/link";
import Frame from "@/components/Frame";

export default function NotFound() {
  return (
    <Frame>
      <main className="now">
        <h1 className="now-intro">Jamais entendu.</h1>
        <p className="lede">
          Cette page n&apos;existe pas, ou c&apos;est un artiste que je n&apos;ai pas encore écouté.{" "}
          <Link href="/">Retour à l&apos;accueil</Link>
        </p>
      </main>
    </Frame>
  );
}
