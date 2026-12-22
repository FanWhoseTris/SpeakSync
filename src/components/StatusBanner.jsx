import React from 'react';
import { AlertTriangle, Info, ShieldAlert, X } from 'lucide-react';

export function StatusBanner({ type = 'info', message, onDismiss }) {
  if (!message) return null;

  const Icon =
    type === 'error' ? ShieldAlert : type === 'warning' ? AlertTriangle : Info;

  return (
    <div className={`status-banner ${type}`} role="alert">
      <div className="status-banner-left">
        <Icon size={18} className="banner-icon" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          className="banner-close"
          onClick={onDismiss}
          aria-label="Đóng thông báo"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
