import React, { useState } from 'react';
import {
  Check,
  CloudUpload,
  Edit3,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  RotateCcw,
  RotateCw,
  Shield,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import type { AuthenticatedSession } from '../types/auth';
import type {
  AdSlot,
  AppBranding,
  KartuSongState,
  ManagedAdminAccount,
  ScreenOrientationMode,
} from '../types/tournament';
import { buildDefaultBranding, simpleSyncHash } from '../utils/tournamentEngine';
import { isSafeHttpsImageUrl, uploadImageToImgbb } from '../utils/imgbbUpload';
import { ASSET_PATHS } from '../utils/menuConfig';
import { ResilientImage } from './ResilientImage';

interface SettingsPageProps {
  session: AuthenticatedSession;
  state: KartuSongState;
  orientationMode: ScreenOrientationMode;
  adSlots: AdSlot[];
  onSetOrientationMode: (mode: ScreenOrientationMode) => void;
  onUpdateBranding: (next: AppBranding) => void | Promise<void>;
  onUpdateAdSlots: (nextSlots: AdSlot[]) => void | Promise<void>;
  onCreateAdminAccount: (account: ManagedAdminAccount) => void;
  onUpdateAdminAccount: (id: string, patch: Partial<ManagedAdminAccount>) => void;
  onDeleteAdminAccount: (id: string) => void;
  onUpdateSelfDisplayName: (nextName: string) => void;
  onSyncToCloud: () => Promise<void>;
  cloudStatus: string;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  session,
  state,
  orientationMode,
  adSlots,
  onSetOrientationMode,
  onUpdateBranding,
  onUpdateAdSlots,
  onCreateAdminAccount,
  onUpdateAdminAccount,
  onDeleteAdminAccount,
  onUpdateSelfDisplayName,
  onSyncToCloud,
  cloudStatus,
}) => {
  const isSuperAdmin = session.verifiedRole === 'super_admin';

  // Admin account creation (Super Admin)
  const [newAdminId, setNewAdminId] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Ad Slot creation state
  const [adTitle, setAdTitle] = useState('');
  const [adSubtitle, setAdSubtitle] = useState('');
  const [adLinkUrl, setAdLinkUrl] = useState('');
  const [adImageUrl, setAdImageUrl] = useState<string | undefined>(undefined);
  const [uploadingAdImage, setUploadingAdImage] = useState(false);
  const [adError, setAdError] = useState<string | null>(null);

  // Edit existing admin
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [editAdminId, setEditAdminId] = useState('');
  const [editAdminName, setEditAdminName] = useState('');
  const [editAdminPassword, setEditAdminPassword] = useState('');

  // Self credential editor (for Admin & Super Admin)
  const selfAccount = state.adminAccounts.find(
    (a) => a.adminId.toLowerCase() === session.username.toLowerCase()
  );
  const [selfId, setSelfId] = useState(selfAccount?.adminId ?? session.username);
  const [selfName, setSelfName] = useState(session.displayName);
  const [selfNewPassword, setSelfNewPassword] = useState('');
  const [syncing, setSyncing] = useState(false);

  // ImgBB upload states & live local preview per branding image
  const [uploadingField, setUploadingField] = useState<{
    backgroundUrl: boolean;
    logoUrl: boolean;
  }>({
    backgroundUrl: false,
    logoUrl: false,
  });
  const [localPreview, setLocalPreview] = useState<{
    backgroundUrl: string | null;
    logoUrl: string | null;
  }>({
    backgroundUrl: null,
    logoUrl: null,
  });
  const [manualUrlInput, setManualUrlInput] = useState<{
    backgroundUrl: string;
    logoUrl: string;
  }>({
    backgroundUrl: '',
    logoUrl: '',
  });
  const [uploadErrors, setUploadErrors] = useState<{
    backgroundUrl: string | null;
    logoUrl: string | null;
  }>({
    backgroundUrl: null,
    logoUrl: null,
  });

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'backgroundUrl' | 'logoUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const previewObjectUrl = URL.createObjectURL(file);
    setLocalPreview((prev) => ({ ...prev, [field]: previewObjectUrl }));
    setUploadErrors((prev) => ({ ...prev, [field]: null }));
    setUploadingField((prev) => ({ ...prev, [field]: true }));

    try {
      const result = await uploadImageToImgbb(file, {
        maxSizeBytes: 5 * 1024 * 1024,
      });

      await onUpdateBranding({
        ...state.branding,
        [field]: result.url,
      });

      flashNotice(
        field === 'backgroundUrl'
          ? 'Gambar background berhasil diunggah ke ImgBB dan disinkronkan ke semua perangkat!'
          : 'Logo sudut kiri atas berhasil diunggah ke ImgBB dan disinkronkan ke semua perangkat!'
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah gambar ke ImgBB. Periksa koneksi internet Anda.';
      setUploadErrors((prev) => ({ ...prev, [field]: message }));
    } finally {
      setUploadingField((prev) => ({ ...prev, [field]: false }));
      setLocalPreview((prev) => ({ ...prev, [field]: null }));
      URL.revokeObjectURL(previewObjectUrl);
      e.target.value = '';
    }
  };

  const handleApplyManualUrl = async (field: 'backgroundUrl' | 'logoUrl') => {
    const raw = manualUrlInput[field].trim();
    setUploadErrors((prev) => ({ ...prev, [field]: null }));
    if (!isSafeHttpsImageUrl(raw)) {
      setUploadErrors((prev) => ({
        ...prev,
        [field]: 'URL gambar harus menggunakan format https:// yang valid.',
      }));
      return;
    }
    setUploadingField((prev) => ({ ...prev, [field]: true }));
    try {
      await onUpdateBranding({
        ...state.branding,
        [field]: raw,
      });
      setManualUrlInput((prev) => ({ ...prev, [field]: '' }));
      flashNotice(
        field === 'backgroundUrl'
          ? 'URL background berhasil diterapkan dan disinkronkan ke Firestore!'
          : 'URL logo berhasil diterapkan dan disinkronkan ke Firestore!'
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal menyimpan URL gambar ke Firestore.';
      setUploadErrors((prev) => ({ ...prev, [field]: message }));
    } finally {
      setUploadingField((prev) => ({ ...prev, [field]: false }));
    }
  };

  const handleAdImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAdError(null);
    setUploadingAdImage(true);
    try {
      const result = await uploadImageToImgbb(file, {
        maxSizeBytes: 5 * 1024 * 1024,
      });
      setAdImageUrl(result.url);
    } catch (err) {
      setAdError(
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah gambar slot iklan ke ImgBB.'
      );
    } finally {
      setUploadingAdImage(false);
      e.target.value = '';
    }
  };

  const handleAddAdSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdError(null);
    if (uploadingAdImage) {
      setAdError('Tunggu hingga proses unggah gambar selesai.');
      return;
    }
    if (adSlots.length >= 6) {
      setAdError('Maksimal 6 slot iklan dapat disimpan.');
      return;
    }
    const cleanTitle = adTitle.trim();
    if (cleanTitle.length < 2) {
      setAdError('Judul slot iklan minimal 2 karakter.');
      return;
    }
    const cleanLink = adLinkUrl.trim();
    if (cleanLink && !/^https:\/\/.+/.test(cleanLink)) {
      setAdError('Tautan iklan harus diawali dengan https://');
      return;
    }

    const newSlot: AdSlot = {
      id: `ad-${Date.now()}`,
      title: cleanTitle.slice(0, 60),
      subtitle: adSubtitle.trim().slice(0, 120),
      ...(adImageUrl ? { imageUrl: adImageUrl } : {}),
      ...(cleanLink ? { linkUrl: cleanLink.slice(0, 300) } : {}),
      active: true,
    };

    await onUpdateAdSlots([...adSlots, newSlot]);
    setAdTitle('');
    setAdSubtitle('');
    setAdLinkUrl('');
    setAdImageUrl(undefined);
    flashNotice('Slot iklan berhasil disimpan dan disinkronkan ke semua perangkat.');
  };

  const handleCreateAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    const cleanedId = newAdminId.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
    if (cleanedId.length < 3) {
      setAdminError('ID Admin minimal 3 karakter (huruf, angka, _, ., -).');
      return;
    }
    if (newAdminPassword.length < 4) {
      setAdminError('Password minimal 4 karakter.');
      return;
    }
    if (state.adminAccounts.some((a) => a.adminId.toLowerCase() === cleanedId)) {
      setAdminError('ID Admin tersebut sudah digunakan.');
      return;
    }

    onCreateAdminAccount({
      id: `adm-${Date.now()}`,
      adminId: cleanedId,
      displayName: newAdminName.trim() || cleanedId,
      passwordHash: simpleSyncHash(newAdminPassword),
      role: 'admin',
      active: true,
      createdAtMs: Date.now(),
    });
    setNewAdminId('');
    setNewAdminName('');
    setNewAdminPassword('');
    flashNotice(`ID Admin "${cleanedId}" berhasil dibuat!`);
  };

  const startEditAccount = (acc: ManagedAdminAccount) => {
    setEditingAccountId(acc.id);
    setEditAdminId(acc.adminId);
    setEditAdminName(acc.displayName);
    setEditAdminPassword('');
  };

  const saveEditAccount = (acc: ManagedAdminAccount) => {
    const cleanedId = editAdminId.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
    if (cleanedId.length < 3) return;
    const patch: Partial<ManagedAdminAccount> = {
      adminId: cleanedId,
      displayName: editAdminName.trim() || cleanedId,
    };
    if (editAdminPassword.trim().length >= 4) {
      patch.passwordHash = simpleSyncHash(editAdminPassword.trim());
    }
    onUpdateAdminAccount(acc.id, patch);
    setEditingAccountId(null);
    flashNotice(`Data Admin "${cleanedId}" diperbarui.`);
  };

  const handleSaveSelfCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedId = selfId.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
    if (cleanedId.length < 3) {
      flashNotice('ID minimal 3 karakter.');
      return;
    }

    if (selfAccount) {
      const patch: Partial<ManagedAdminAccount> = {
        adminId: cleanedId,
        displayName: selfName.trim() || cleanedId,
      };
      if (selfNewPassword.trim().length >= 4) {
        patch.passwordHash = simpleSyncHash(selfNewPassword.trim());
      }
      onUpdateAdminAccount(selfAccount.id, patch);
    } else if (isSuperAdmin && selfNewPassword.trim().length >= 4) {
      // Allow Super Admin to also keep a managed credential alias
      onCreateAdminAccount({
        id: `adm-sa-${Date.now()}`,
        adminId: cleanedId,
        displayName: selfName.trim() || 'Super Admin',
        passwordHash: simpleSyncHash(selfNewPassword.trim()),
        role: 'super_admin',
        active: true,
        createdAtMs: Date.now(),
      });
    }

    if (selfName.trim()) {
      onUpdateSelfDisplayName(selfName.trim());
    }
    setSelfNewPassword('');
    flashNotice('ID & Password akun Anda berhasil disimpan.');
  };

  const handleCloudSyncClick = async () => {
    setSyncing(true);
    try {
      await onSyncToCloud();
      flashNotice('Seluruh data turnamen disinkronkan ke Cloud Firestore.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-4 py-2.5 text-xs font-semibold text-emerald-200"
        >
          {notice}
        </div>
      )}

      {/* Row 1: Branding (Background & Top-Left Logo + Opacity) + Screen Orientation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Background Customizer */}
        <section className="lg:col-span-6 arena-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-[#F5C544]" />
              Background Aplikasi
            </h2>
            <button
              type="button"
              onClick={async () => {
                setUploadErrors((prev) => ({ ...prev, backgroundUrl: null }));
                const def = buildDefaultBranding();
                try {
                  await onUpdateBranding({
                    ...state.branding,
                    backgroundUrl: def.backgroundUrl,
                    backgroundOpacity: def.backgroundOpacity,
                  });
                  flashNotice('Background dikembalikan ke bawaan.');
                } catch (err) {
                  setUploadErrors((prev) => ({
                    ...prev,
                    backgroundUrl:
                      err instanceof Error ? err.message : 'Gagal mereset background.',
                  }));
                }
              }}
              className="text-[11px] text-amber-300 hover:text-amber-200 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Default
            </button>
          </div>

          <div className="flex items-start gap-4">
            <div className="relative w-28 h-20 rounded-xl overflow-hidden border border-amber-400/50 bg-[#050811] shrink-0">
              <ResilientImage
                src={localPreview.backgroundUrl ?? state.branding.backgroundUrl}
                fallbackSrc={ASSET_PATHS.background}
                alt="Pratinjau Background"
                style={{ opacity: state.branding.backgroundOpacity }}
                className="w-full h-full object-cover"
              />
              {uploadingField.backgroundUrl && (
                <div className="absolute inset-0 bg-[#050811]/80 flex flex-col items-center justify-center gap-1">
                  <Loader2 className="w-4 h-4 text-[#F5C544] animate-spin" aria-hidden="true" />
                  <span className="text-[10px] font-bold text-amber-200">Mengunggah...</span>
                </div>
              )}
            </div>
            <div className="flex-1 space-y-2.5 min-w-0">
              <label
                className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-amber-400/60 bg-[#0F1C36] text-amber-200 text-xs font-bold transition-colors ${
                  uploadingField.backgroundUrl
                    ? 'opacity-70 cursor-wait pointer-events-none'
                    : 'hover:bg-[#192B52] cursor-pointer'
                }`}
              >
                {uploadingField.backgroundUrl ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Mengunggah gambar...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ganti Gambar Background</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingField.backgroundUrl}
                  onChange={(e) => handleImageUpload(e, 'backgroundUrl')}
                  className="sr-only"
                />
              </label>

              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  value={manualUrlInput.backgroundUrl}
                  onChange={(e) =>
                    setManualUrlInput((prev) => ({ ...prev, backgroundUrl: e.target.value }))
                  }
                  placeholder="Atau tempel URL gambar https://..."
                  className="flex-1 min-w-0 h-8 rounded-lg bg-[#091224] border border-slate-700 px-2.5 text-[11px] text-white placeholder:text-slate-500"
                />
                <button
                  type="button"
                  disabled={uploadingField.backgroundUrl || !manualUrlInput.backgroundUrl.trim()}
                  onClick={() => void handleApplyManualUrl('backgroundUrl')}
                  className="h-8 px-2.5 rounded-lg border border-amber-400/50 bg-[#132240] hover:bg-[#1D325E] text-amber-200 text-[11px] font-bold disabled:opacity-45 shrink-0"
                >
                  Terapkan
                </button>
              </div>

              {uploadErrors.backgroundUrl && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-500/45 bg-red-950/50 px-3 py-2 text-[11px] text-red-200"
                >
                  {uploadErrors.backgroundUrl}
                </p>
              )}

              <div>
                <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
                  <span>Transparansi / Opacity Background</span>
                  <strong className="font-mono text-amber-200">
                    {Math.round(state.branding.backgroundOpacity * 100)}%
                  </strong>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round(state.branding.backgroundOpacity * 100)}
                  onChange={(e) =>
                    void onUpdateBranding({
                      ...state.branding,
                      backgroundOpacity: Number(e.target.value) / 100,
                    })
                  }
                  aria-label="Opacity background"
                  className="w-full accent-amber-400"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Top-Left Logo Customizer */}
        <section className="lg:col-span-6 arena-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-[#F5C544]" />
              Logo Aplikasi (Sudut Kiri Atas)
            </h2>
            <button
              type="button"
              onClick={async () => {
                setUploadErrors((prev) => ({ ...prev, logoUrl: null }));
                const def = buildDefaultBranding();
                try {
                  await onUpdateBranding({
                    ...state.branding,
                    logoUrl: def.logoUrl,
                    logoOpacity: def.logoOpacity,
                  });
                  flashNotice('Logo dikembalikan ke bawaan NNC Arena.');
                } catch (err) {
                  setUploadErrors((prev) => ({
                    ...prev,
                    logoUrl: err instanceof Error ? err.message : 'Gagal mereset logo.',
                  }));
                }
              }}
              className="text-[11px] text-amber-300 hover:text-amber-200 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Default
            </button>
          </div>

          <div className="flex items-start gap-4">
            <div className="relative w-28 h-20 rounded-xl overflow-hidden border border-amber-400/50 bg-[#050811] flex items-center justify-center p-2 shrink-0">
              <ResilientImage
                src={localPreview.logoUrl ?? state.branding.logoUrl}
                fallbackSrc={ASSET_PATHS.logo}
                alt="Pratinjau Logo"
                style={{ opacity: state.branding.logoOpacity }}
                className="max-h-full max-w-full object-contain"
              />
              {uploadingField.logoUrl && (
                <div className="absolute inset-0 bg-[#050811]/80 flex flex-col items-center justify-center gap-1">
                  <Loader2 className="w-4 h-4 text-[#F5C544] animate-spin" aria-hidden="true" />
                  <span className="text-[10px] font-bold text-amber-200">Mengunggah...</span>
                </div>
              )}
            </div>
            <div className="flex-1 space-y-2.5 min-w-0">
              <label
                className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-amber-400/60 bg-[#0F1C36] text-amber-200 text-xs font-bold transition-colors ${
                  uploadingField.logoUrl
                    ? 'opacity-70 cursor-wait pointer-events-none'
                    : 'hover:bg-[#192B52] cursor-pointer'
                }`}
              >
                {uploadingField.logoUrl ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Mengunggah gambar...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ganti Logo Aplikasi</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingField.logoUrl}
                  onChange={(e) => handleImageUpload(e, 'logoUrl')}
                  className="sr-only"
                />
              </label>

              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  value={manualUrlInput.logoUrl}
                  onChange={(e) =>
                    setManualUrlInput((prev) => ({ ...prev, logoUrl: e.target.value }))
                  }
                  placeholder="Atau tempel URL logo https://..."
                  className="flex-1 min-w-0 h-8 rounded-lg bg-[#091224] border border-slate-700 px-2.5 text-[11px] text-white placeholder:text-slate-500"
                />
                <button
                  type="button"
                  disabled={uploadingField.logoUrl || !manualUrlInput.logoUrl.trim()}
                  onClick={() => void handleApplyManualUrl('logoUrl')}
                  className="h-8 px-2.5 rounded-lg border border-amber-400/50 bg-[#132240] hover:bg-[#1D325E] text-amber-200 text-[11px] font-bold disabled:opacity-45 shrink-0"
                >
                  Terapkan
                </button>
              </div>

              {uploadErrors.logoUrl && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-500/45 bg-red-950/50 px-3 py-2 text-[11px] text-red-200"
                >
                  {uploadErrors.logoUrl}
                </p>
              )}

              <div>
                <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
                  <span>Transparansi / Opacity Logo</span>
                  <strong className="font-mono text-amber-200">
                    {Math.round(state.branding.logoOpacity * 100)}%
                  </strong>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={Math.round(state.branding.logoOpacity * 100)}
                  onChange={(e) =>
                    void onUpdateBranding({
                      ...state.branding,
                      logoOpacity: Number(e.target.value) / 100,
                    })
                  }
                  aria-label="Opacity logo"
                  className="w-full accent-amber-400"
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: Rotasi Layar + Cloud Sync */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 arena-panel rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2">
              <RotateCw className="w-4 h-4 text-[#F5C544]" />
              Rotasi Tampilan Layar
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Ubah orientasi aplikasi (disinkronkan otomatis ke Firestore untuk semua perangkat).
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(['auto', 'landscape', 'portrait'] as ScreenOrientationMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onSetOrientationMode(mode)}
                className={`h-9 px-3.5 rounded-lg text-xs font-bold uppercase ${
                  orientationMode === mode
                    ? 'gold-cta-button text-[#0A0E19]'
                    : 'border border-slate-700 bg-[#091224] text-slate-300 hover:border-amber-400/50'
                }`}
              >
                {mode === 'auto' ? 'Auto' : mode === 'landscape' ? 'Lanskap' : 'Potret'}
              </button>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 arena-panel rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#FCE286] uppercase tracking-wider">
              Sinkronisasi Database
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">{cloudStatus}</p>
          </div>
          <button
            type="button"
            disabled={syncing}
            onClick={handleCloudSyncClick}
            className="gold-cta-button h-9 px-4 rounded-lg text-[#0A0E19] text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <CloudUpload className="w-4 h-4" />
            <span>{syncing ? 'Menyimpan...' : 'Simpan ke Cloud'}</span>
          </button>
        </section>
      </div>

      {/* Row 2.5: Slot Iklan / Sponsor Manager (Synced via Firestore app_settings/branding) */}
      <section className="arena-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-[#F5C544]" />
              Slot Iklan &amp; Sponsor ({adSlots.length}/6)
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Kelola banner iklan atau sponsor yang tampil otomatis di halaman utama seluruh perangkat.
            </p>
          </div>
        </div>

        {adError && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/45 bg-red-950/50 px-3 py-2 text-xs text-red-200"
          >
            {adError}
          </div>
        )}

        <form
          onSubmit={handleAddAdSlot}
          className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
        >
          <div className="md:col-span-3">
            <label className="block text-[11px] text-slate-300 mb-1">Judul Sponsor / Iklan *</label>
            <input
              type="text"
              maxLength={60}
              value={adTitle}
              onChange={(e) => setAdTitle(e.target.value)}
              placeholder="Contoh: Sponsor Resmi Arena"
              className="w-full h-9 rounded-lg bg-[#091224] border border-amber-400/45 px-2.5 text-xs text-white"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] text-slate-300 mb-1">Keterangan Singkat</label>
            <input
              type="text"
              maxLength={120}
              value={adSubtitle}
              onChange={(e) => setAdSubtitle(e.target.value)}
              placeholder="Promo / info sponsor..."
              className="w-full h-9 rounded-lg bg-[#091224] border border-amber-400/45 px-2.5 text-xs text-white"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] text-slate-300 mb-1">Link Tujuan (Opsional)</label>
            <input
              type="url"
              maxLength={300}
              value={adLinkUrl}
              onChange={(e) => setAdLinkUrl(e.target.value)}
              placeholder="https://..."
              className="w-full h-9 rounded-lg bg-[#091224] border border-amber-400/45 px-2.5 text-xs text-white"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] text-slate-300 mb-1">Gambar (ImgBB)</label>
            <label
              className={`h-9 px-2.5 rounded-lg border border-amber-400/55 bg-[#0F1C36] text-amber-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 w-full ${
                uploadingAdImage ? 'opacity-70 cursor-wait pointer-events-none' : 'hover:bg-[#192B52] cursor-pointer'
              }`}
            >
              {uploadingAdImage ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span className="truncate">Mengunggah gambar...</span>
                </>
              ) : adImageUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span className="truncate">Gambar Siap</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="truncate">Upload Banner</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                disabled={uploadingAdImage}
                onChange={handleAdImageUpload}
                className="sr-only"
              />
            </label>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={uploadingAdImage || adSlots.length >= 6}
              className="gold-cta-button w-full h-9 rounded-lg text-[#0A0E19] text-xs font-extrabold disabled:opacity-50"
            >
              Tambah Slot
            </button>
          </div>
        </form>

        {adSlots.length === 0 ? (
          <p className="text-xs text-slate-400 bg-[#091224]/80 border border-slate-800 rounded-xl p-3.5">
            Belum ada slot iklan aktif. Tambahkan slot iklan di atas untuk menampilkannya di beranda semua perangkat.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {adSlots.map((slot) => (
              <div
                key={slot.id}
                className="rounded-xl border border-amber-400/35 bg-[#091224]/90 p-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {slot.imageUrl && (
                    <ResilientImage
                      src={slot.imageUrl}
                      alt={slot.title}
                      className="w-12 h-12 rounded-lg object-cover border border-amber-400/40 shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{slot.title}</p>
                    {slot.subtitle && (
                      <p className="text-[11px] text-slate-400 truncate">{slot.subtitle}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateAdSlots(
                        adSlots.map((s) =>
                          s.id === slot.id ? { ...s, active: !s.active } : s
                        )
                      )
                    }
                    className={`px-2 py-1 rounded text-[10px] font-bold ${
                      slot.active
                        ? 'bg-emerald-800/80 text-emerald-100'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {slot.active ? 'Aktif' : 'Nonaktif'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateAdSlots(adSlots.filter((s) => s.id !== slot.id))
                    }
                    aria-label={`Hapus slot ${slot.title}`}
                    className="p-1.5 rounded bg-red-700/85 hover:bg-red-600 text-white"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Row 3: Account Security — Edit Own ID/Password + Super Admin Admin-ID Manager (ZERO Gmail!) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Edit Own ID & Password */}
        <section className="lg:col-span-5 arena-panel rounded-2xl p-4 sm:p-5 space-y-3.5">
          <h2 className="text-sm font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#F5C544]" />
            Edit ID &amp; Password Saya ({isSuperAdmin ? 'Super Admin' : 'Admin'})
          </h2>
          <p className="text-xs text-slate-300">
            {isSuperAdmin
              ? 'Anda login sebagai Super Admin melalui akun Google terdaftar. Anda dapat memperbarui nama tampilan serta ID/password cadangan di bawah.'
              : 'Perbarui ID Admin, nama tampilan, atau password login Anda.'}
          </p>
          <form onSubmit={handleSaveSelfCredentials} className="space-y-3">
            <div>
              <label className="block text-xs text-amber-200 mb-1">ID Akun</label>
              <input
                type="text"
                value={selfId}
                onChange={(e) => setSelfId(e.target.value)}
                className="w-full h-10 rounded-lg bg-[#091224] border border-amber-400/45 px-3 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-amber-200 mb-1">Nama Tampilan</label>
              <input
                type="text"
                value={selfName}
                onChange={(e) => setSelfName(e.target.value)}
                className="w-full h-10 rounded-lg bg-[#091224] border border-amber-400/45 px-3 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-amber-200 mb-1">
                Password Baru (kosongkan jika tidak diubah)
              </label>
              <input
                type="password"
                value={selfNewPassword}
                onChange={(e) => setSelfNewPassword(e.target.value)}
                placeholder="Minimal 4 karakter"
                className="w-full h-10 rounded-lg bg-[#091224] border border-amber-400/45 px-3 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="gold-cta-button w-full h-10 rounded-xl text-[#0A0E19] text-xs font-extrabold uppercase tracking-wider"
            >
              Simpan Perubahan Akun
            </button>
          </form>
        </section>

        {/* Super Admin Only: Create & Manage Admin IDs */}
        <section className="lg:col-span-7 arena-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#F5C544]" />
              Manajemen ID Admin (Khusus Super Admin)
            </h2>
          </div>

          {!isSuperAdmin ? (
            <p className="text-xs text-slate-300 bg-[#091224] border border-slate-800 rounded-xl p-4">
              Pembuatan dan penghapusan ID Admin baru hanya dapat dilakukan oleh Super Admin.
            </p>
          ) : (
            <>
              {adminError && (
                <div className="rounded-lg border border-red-500/45 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                  {adminError}
                </div>
              )}

              <form
                onSubmit={handleCreateAdmin}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
              >
                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-slate-300 mb-1">ID Admin *</label>
                  <input
                    type="text"
                    value={newAdminId}
                    onChange={(e) => setNewAdminId(e.target.value)}
                    placeholder="panitia02"
                    className="w-full h-9 rounded-lg bg-[#091224] border border-amber-400/45 px-2.5 text-xs text-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-slate-300 mb-1">Nama Panitia</label>
                  <input
                    type="text"
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder="Panitia Meja 2"
                    className="w-full h-9 rounded-lg bg-[#091224] border border-amber-400/45 px-2.5 text-xs text-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-slate-300 mb-1">Password *</label>
                  <input
                    type="password"
                    value={newAdminPassword}
                    onChange={(e) => setNewAdminPassword(e.target.value)}
                    placeholder="Min. 4 karakter"
                    className="w-full h-9 rounded-lg bg-[#091224] border border-amber-400/45 px-2.5 text-xs text-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    className="gold-cta-button w-full h-9 rounded-lg text-[#0A0E19] text-xs font-extrabold inline-flex items-center justify-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Buat Admin</span>
                  </button>
                </div>
              </form>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-amber-400/35 text-amber-200 text-[11px] uppercase">
                      <th className="py-2 px-2.5">ID Admin</th>
                      <th className="py-2 px-2.5">Nama</th>
                      <th className="py-2 px-2.5">Status</th>
                      <th className="py-2 px-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {state.adminAccounts.map((acc) => {
                      const isEd = editingAccountId === acc.id;
                      return (
                        <tr key={acc.id}>
                          <td className="py-2 px-2.5 font-mono font-bold text-white">
                            {isEd ? (
                              <input
                                type="text"
                                value={editAdminId}
                                onChange={(e) => setEditAdminId(e.target.value)}
                                className="h-7 w-28 rounded bg-[#091224] border border-amber-400 px-2 text-xs text-white"
                              />
                            ) : (
                              acc.adminId
                            )}
                          </td>
                          <td className="py-2 px-2.5 text-slate-200">
                            {isEd ? (
                              <div className="flex flex-wrap gap-1.5">
                                <input
                                  type="text"
                                  value={editAdminName}
                                  onChange={(e) => setEditAdminName(e.target.value)}
                                  className="h-7 w-28 rounded bg-[#091224] border border-amber-400 px-2 text-xs text-white"
                                />
                                <input
                                  type="password"
                                  value={editAdminPassword}
                                  onChange={(e) => setEditAdminPassword(e.target.value)}
                                  placeholder="Password baru"
                                  className="h-7 w-28 rounded bg-[#091224] border border-amber-400 px-2 text-xs text-white"
                                />
                              </div>
                            ) : (
                              acc.displayName
                            )}
                          </td>
                          <td className="py-2 px-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAdminAccount(acc.id, { active: !acc.active })
                              }
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                acc.active
                                  ? 'bg-emerald-800/80 text-emerald-100'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {acc.active ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {isEd ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => saveEditAccount(acc)}
                                    className="p-1 rounded bg-emerald-600 text-white"
                                    aria-label="Simpan"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingAccountId(null)}
                                    className="p-1 rounded bg-slate-700 text-slate-200"
                                    aria-label="Batal"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startEditAccount(acc)}
                                    className="p-1.5 rounded bg-blue-700/85 hover:bg-blue-600 text-white"
                                    aria-label={`Edit ${acc.adminId}`}
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteAdminAccount(acc.id)}
                                    className="p-1.5 rounded bg-red-700/85 hover:bg-red-600 text-white"
                                    aria-label={`Hapus ${acc.adminId}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
