import { IBM_Plex_Sans_KR, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const sans = IBM_Plex_Sans_KR({ weight: ["400", "500", "700"], subsets: ["latin"] });
const mono = IBM_Plex_Mono({ weight: ["400", "500"], subsets: ["latin"], variable: "--plex-mono" });

export const viewport = { viewportFit: "cover" };

export const metadata = {
  title: "소버 큐리어스 | 성수 야간 코스 추천",
  description:
    "성수에서 술 없이 즐길 야간 코스를 추천받고 소버 나이트와 시간대별 할인 상품을 예약하세요.",
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><path fill='%236ee7c5' d='M26 22A14 14 0 0 1 10 4a14 14 0 1 0 16 18'/></svg>",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className={sans.className + " " + mono.variable}>{children}</body>
    </html>
  );
}
