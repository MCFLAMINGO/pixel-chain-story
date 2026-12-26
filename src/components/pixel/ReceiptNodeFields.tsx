import { useEffect, useState } from "react";
import {
  loadReceiptNodeSecret,
  loadReceiptNodeUrl,
  saveReceiptNodeConfig,
} from "@/lib/pixel/continuity-receipt-node";

export function ReceiptNodeFields({
  showSecret,
  onChange,
}: {
  showSecret: boolean;
  onChange?: (cfg: { nodeUrl: string; secret: string }) => void;
}) {
  const [nodeUrl, setNodeUrl] = useState("");
  const [secret, setSecret] = useState("");

  useEffect(() => {
    const search = typeof window !== "undefined" ? window.location.search : "";
    const nextUrl = loadReceiptNodeUrl(search);
    const nextSecret = loadReceiptNodeSecret();
    setNodeUrl(nextUrl);
    setSecret(nextSecret);
    onChange?.({ nodeUrl: nextUrl, secret: nextSecret });
    // Load once on mount; parent reads live values via onChange.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function persist(nextUrl: string, nextSecret: string) {
    saveReceiptNodeConfig({ nodeUrl: nextUrl, secret: nextSecret });
    onChange?.({ nodeUrl: nextUrl, secret: nextSecret });
  }

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
          Pixel node URL
        </span>
        <input
          className="continuity-input mt-1.5 font-mono text-xs"
          value={nodeUrl}
          onChange={(e) => {
            const next = e.target.value;
            setNodeUrl(next);
            persist(next, secret);
          }}
          placeholder="http://127.0.0.1:8545"
          data-testid="receipt-node-url"
          autoComplete="off"
        />
      </label>
      {showSecret && (
        <label className="block">
          <span className="font-pixel text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
            Continuity secret — needed to copy a receipt onto the node
          </span>
          <input
            className="continuity-input mt-1.5 font-mono text-xs"
            type="password"
            value={secret}
            onChange={(e) => {
              const next = e.target.value;
              setSecret(next);
              persist(nodeUrl, next);
            }}
            data-testid="receipt-node-secret"
            autoComplete="off"
          />
        </label>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        One Pixel node can hold the receipt so another device can check the code. That is not
        independent multi-country replication. Checking does not need the secret or this browser’s
        localStorage.
      </p>
    </div>
  );
}
