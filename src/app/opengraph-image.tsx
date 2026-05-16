import { ImageResponse } from "next/og";

export const alt = "BotForge — AI-конструктор Telegram-ботов";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "#020617",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          justifyContent: "center",
          padding: 80,
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: -200,
            left: -100,
            width: 700,
            height: 700,
            background: "radial-gradient(circle, rgba(58,163,253,0.35) 0%, rgba(0,0,0,0) 70%)",
          }}
        />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            marginBottom: 36,
          }}
        >
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 18,
              background: "linear-gradient(135deg, #5dc0ff, #2186f2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 44,
              color: "white",
              fontWeight: 900,
            }}
          >
            BF
          </div>
          <div style={{ color: "white", fontSize: 48, fontWeight: 700 }}>BotForge</div>
        </div>
        <div
          style={{
            color: "white",
            fontSize: 88,
            fontWeight: 800,
            lineHeight: 1.05,
            maxWidth: 1000,
            letterSpacing: -2,
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
          }}
        >
          <span>Боты, которые работают.</span>
          <span
            style={{
              background: "linear-gradient(90deg, #5dc0ff, #2186f2)",
              backgroundClip: "text",
              color: "transparent",
              display: "block",
            }}
          >
            Без блок-схем.
          </span>
        </div>
        <div
          style={{
            color: "rgba(255,255,255,0.7)",
            fontSize: 30,
            marginTop: 40,
            maxWidth: 950,
          }}
        >
          Опиши задачу — получи production-ready Telegram-бота за 60 секунд.
        </div>
      </div>
    ),
    { ...size }
  );
}
