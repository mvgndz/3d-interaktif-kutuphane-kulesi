import { ChatProvider } from "@/components/chat/chat-provider";
import { ChatLauncher } from "@/components/chat/open-chat-button";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { ToastProvider } from "@/components/ui/toast";

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ChatProvider>
        <a href="#icerik" className="fixed top-2 left-2 z-70 -translate-y-20 rounded-md bg-night px-4 py-3 font-semibold text-paper focus:translate-y-0">İçeriğe geç</a>
        <SiteHeader />
        <main id="icerik" tabIndex={-1} className="grow outline-none">{children}</main>
        <SiteFooter />
        <ChatLauncher />
      </ChatProvider>
    </ToastProvider>
  );
}
