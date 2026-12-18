import { ImageResponse } from "next/og";

export const alt = "pulsar : ce que j'écoute en ce moment, relevé depuis Spotify";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#f3efe6",
          color: "#1d1b17",
          padding: 72,
        }}
      >
        <div style={{ fontSize: 32, color: "#6e685c" }}>pulsar.lainocs.fr</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 150, fontStyle: "italic", lineHeight: 1 }}>pulsar</div>
          <div style={{ fontSize: 40, marginTop: 24, color: "#6e685c" }}>Ce que j’écoute en ce moment, et ce que j’ai écouté avant.</div>
        </div>
        <div style={{ width: 120, height: 8, background: "#b8432b" }} />
      </div>
    ),
    size,
  );
}
