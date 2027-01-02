import type { Metadata } from "next";
import "./globals.css";
import "./dialogs.css";

export const metadata: Metadata = {
  title: "LLM Arena Compare · 模型自选对比",
  description:
    "对比自选模型在 Arena 八张榜单上的得分、排名变化，以及 OpenRouter 的 API 参考价和上下文长度。",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <link
          rel="preload"
          href="/api/arena"
          as="fetch"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/geist-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              '(()=>{let t;try{t=localStorage.getItem("llm-arena-compare:theme");if(localStorage.getItem("llm-arena-compare:language")==="en")document.documentElement.lang="en"}catch{}document.documentElement.classList.toggle("dark",t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))})()',
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
