import type { Metadata } from "next";
import "./globals.css";
import "./dialogs.css";

export const metadata: Metadata = {
  title: "LLM Arena Compare · 模型自选对比",
  description:
    "自选 AI 模型，在 Arena 多个榜单查看同榜分差、名次变化、参考价格与上下文。Compare model scores within Arena boards and track rank changes.",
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
