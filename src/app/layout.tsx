import "./globals.css";

export const metadata = {
  title: "NEXORA-ONE AI",
  description: "Your intelligence space"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
