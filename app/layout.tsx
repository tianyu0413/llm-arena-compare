import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "LLM Arena Compare · 模型自选",
  description:
    "Compare Arena Text and WebDev scores, ranks and OpenRouter reference prices.",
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
        <script
          dangerouslySetInnerHTML={{
            __html: `try{const t=localStorage.getItem('llm-arena-compare:theme');document.documentElement.classList.toggle('dark',t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))}catch{}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
