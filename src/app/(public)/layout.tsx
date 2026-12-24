import { PublicThemeProvider } from "@/providers/theme-provider";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PublicThemeProvider>{children}</PublicThemeProvider>;
}
