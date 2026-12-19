import Image from "next/image";

export default function Cover({ url, sizes }: { url: string | undefined; sizes: string }) {
  return (
    <span className="cover">{url && <Image src={url} alt="" fill sizes={sizes} className="object-cover" />}</span>
  );
}
