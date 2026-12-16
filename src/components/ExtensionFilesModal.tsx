import { useState } from 'react';
import { Check, Copy, Download, FileCode, X } from 'lucide-react';
import manifestRaw from '../../extension/manifest.json?raw';
import backgroundRaw from '../../extension/background.js?raw';
import pageBridgeRaw from '../../extension/page-bridge.js?raw';
import contentRaw from '../../extension/content.js?raw';
import popupHtmlRaw from '../../extension/popup.html?raw';
import popupJsRaw from '../../extension/popup.js?raw';
import readmeRaw from '../../extension/README.md?raw';
import { buildZipBlob } from '../simulator/zipBuilder';

interface ExtensionFilesModalProps {
  open: boolean;
  onClose: () => void;
}

const EXTENSION_FILES = [
  { name: 'manifest.json', path: 'extension/manifest.json', content: manifestRaw },
  { name: 'background.js', path: 'extension/background.js', content: backgroundRaw },
  { name: 'page-bridge.js', path: 'extension/page-bridge.js', content: pageBridgeRaw },
  { name: 'content.js', path: 'extension/content.js', content: contentRaw },
  { name: 'popup.html', path: 'extension/popup.html', content: popupHtmlRaw },
  { name: 'popup.js', path: 'extension/popup.js', content: popupJsRaw },
  { name: 'README.md', path: 'extension/README.md', content: readmeRaw }
] as const;

export function ExtensionFilesModal({ open, onClose }: ExtensionFilesModalProps) {
  const [selectedName, setSelectedName] = useState<string>('manifest.json');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const currentFile =
    EXTENSION_FILES.find((f) => f.name === selectedName) ?? EXTENSION_FILES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadZip = () => {
    const blob = buildZipBlob(
      EXTENSION_FILES.map((f) => ({
        path: f.path,
        content: f.content
      }))
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'antigravity-focus-queue-extension.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Chrome Extension Files"
        className="w-full max-w-[960px] h-[82vh] rounded-xl border flex flex-col overflow-hidden shadow-2xl"
        style={{
          backgroundColor: 'var(--card)',
          borderColor: 'var(--border)',
          color: 'var(--foreground)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-4 shrink-0"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold m-0">
              Standalone Chrome Extension (Manifest V3)
            </h2>
            <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
              Zero build step · Load the unpacked extension/ folder directly in chrome://extensions
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadZip}
              className="h-8 px-3.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
              style={{
                backgroundColor: 'var(--primary)',
                color: '#ffffff'
              }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download extension.zip</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-md inline-flex items-center justify-center cursor-pointer hover:bg-[var(--muted)]"
              style={{ color: 'var(--muted-foreground)' }}
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Install quick steps */}
        <div
          className="px-5 py-2.5 border-b text-xs flex flex-wrap items-center gap-x-5 gap-y-1 shrink-0"
          style={{
            backgroundColor: 'var(--sidebar)',
            borderColor: 'var(--border)',
            color: 'var(--muted-foreground)'
          }}
        >
          <span>1. Download and unzip the archive (or use extension/ directly)</span>
          <span>2. Open chrome://extensions and enable Developer mode</span>
          <span>3. Click Load unpacked and select the extension/ folder</span>
        </div>

        {/* Split file explorer + code preview */}
        <div className="flex-1 min-h-0 flex">
          <nav
            className="w-[210px] shrink-0 border-r p-2.5 space-y-0.5 overflow-y-auto"
            style={{
              backgroundColor: 'var(--sidebar)',
              borderColor: 'var(--border)'
            }}
          >
            {EXTENSION_FILES.map((file) => {
              const active = file.name === currentFile.name;
              return (
                <button
                  key={file.name}
                  type="button"
                  onClick={() => setSelectedName(file.name)}
                  className="w-full h-8 px-2.5 rounded-md flex items-center gap-2 text-xs font-mono cursor-pointer text-left transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--muted)' : 'transparent',
                    color: active ? 'var(--foreground)' : 'var(--muted-foreground)',
                    fontWeight: active ? 600 : 400
                  }}
                >
                  <FileCode className="w-3.5 h-3.5 shrink-0 opacity-75" />
                  <span className="truncate">{file.name}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex-1 min-w-0 flex flex-col">
            <div
              className="h-10 px-4 border-b flex items-center justify-between shrink-0"
              style={{ borderColor: 'var(--border)' }}
            >
              <span className="text-xs font-mono" style={{ color: 'var(--muted-foreground)' }}>
                {currentFile.path}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--muted)] whitespace-nowrap"
                style={{
                  borderColor: 'var(--border)',
                  color: 'var(--foreground)'
                }}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy file'}</span>
              </button>
            </div>

            <pre
              className="flex-1 overflow-auto p-4 m-0 text-[12px] leading-relaxed font-mono"
              style={{
                backgroundColor: 'var(--background)',
                color: 'var(--foreground)'
              }}
            >
              <code>{currentFile.content}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
