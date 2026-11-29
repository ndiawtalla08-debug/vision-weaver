import { useEffect, useState } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "tsa-install-dismissed";

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

export function InstallAppButton() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [visible, setVisible] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (isStandalone() || sessionStorage.getItem(DISMISS_KEY)) return;
    if (isIos()) {
      setIos(true);
      setVisible(true);
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as InstallPromptEvent);
      setVisible(true);
    };
    const onInstalled = () => setVisible(false);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!visible) return null;

  const install = async () => {
    if (promptEvent) {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      setPromptEvent(null);
      if (outcome === "accepted") setVisible(false);
    } else if (ios) {
      setGuideOpen(true);
    }
  };

  const dismiss = () => {
    sessionStorage.setItem(DISMISS_KEY, "1");
    setVisible(false);
  };

  return (
    <>
      <div
        className="fixed bottom-4 right-4 z-50 flex items-center gap-1 rounded-full border border-primary/40 bg-card p-1 shadow-lg"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <Button onClick={install} className="rounded-full" size="sm">
          <Download />
          Installer l’application
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-full"
          onClick={dismiss}
          aria-label="Masquer"
        >
          <X />
        </Button>
      </div>
      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Installer ToutSuiteAnnonces sur iPhone</DialogTitle>
            <DialogDescription>Quatre étapes rapides dans Safari.</DialogDescription>
          </DialogHeader>
          <ol className="space-y-3 text-sm">
            <li>1. Ouvrez ToutSuiteAnnonces dans <strong>Safari</strong>.</li>
            <li className="flex items-center gap-2">
              2. Appuyez sur le bouton Partager <Share className="h-4 w-4 text-primary" />
            </li>
            <li className="flex items-center gap-2">
              3. Choisissez « Sur l’écran d’accueil » <SquarePlus className="h-4 w-4 text-primary" />
            </li>
            <li>4. Appuyez sur « Ajouter » pour confirmer.</li>
          </ol>
        </DialogContent>
      </Dialog>
    </>
  );
}
