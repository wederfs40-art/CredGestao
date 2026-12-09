import React, { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import {
  apiFetch,
  formatBRL,
  isValidCpf,
  maskCep,
  maskCpf,
  maskPhone,
  translateCategory,
} from "../lib/api";
import LoanSimulator from "../components/LoanSimulator";
import BrandMark from "../components/BrandMark";
import ThemeToggleButton from "../components/ThemeToggleButton";
import DeveloperCredits from "../components/DeveloperCredits";
import { useBranding } from "../lib/theme";

interface UploadedDoc {
  id: number;
  category: string;
  file_name: string;
  file_size: number;
}

const STEPS = [
  { id: 1, label: "Dados Pessoais" },
  { id: 2, label: "Profissional" },
  { id: 3, label: "Financeiro" },
  { id: 4, label: "Garantias" },
  { id: 5, label: "Empréstimo" },
  { id: 6, label: "KYC e Docs" },
];

export default function PreAnalysisPublicPage() {
  const { token } = useParams<{ token?: string }>();
  const { branding, activeLogo } = useBranding();
  const [searchParams] = useSearchParams();
  const initialAmountParam = searchParams.get("amount") || "";
  const initialMonthsParam = searchParams.get("months") || "6";
  const referralCodeParam = (searchParams.get("ref") || "").trim().toUpperCase();
  const initialModalityParam =
    searchParams.get("modality") === "juros_mensais" ? "juros_mensais" : "amortizacao";

  const [companyName, setCompanyName] = useState("CredGestão Crédito Pessoal");
  const [logoDataUrl, setLogoDataUrl] = useState("");
  const [customPrivacyPolicy, setCustomPrivacyPolicy] = useState("");
  const [lgpdAccepted, setLgpdAccepted] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingCat, setUploadingCat] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [submittedProtocol, setSubmittedProtocol] = useState<string | null>(null);
  const [uploadedDocs, setUploadedDocs] = useState<UploadedDoc[]>([]);
  const [cepLoading, setCepLoading] = useState(false);

  // KYC Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);

  const [form, setForm] = useState({
    fullName: "",
    cpf: "",
    birthDate: "",
    phone: "",
    email: "",
    cep: "",
    address: "",
    workLocation: "",
    companyName: "",
    profession: "",
    employmentTime: "",
    employmentMonths: "12",
    employmentType: "CLT",
    monthlyIncome: "",
    otherIncome: "0",
    existingLoans: "",
    existingLoansMonthly: "0",
    existingFinancing: "",
    existingFinancingMonthly: "0",
    monthlyExpenses: "",
    statedPaymentCapacity: "",
    hasVehicle: false,
    vehiclePlate: "",
    hasProperty: false,
    hasGoldOrOther: false,
    collateralDescription: "",
    collateralEstimatedValue: "0",
    collateralPaidOffAndOwned: false,
    requestedAmount: initialAmountParam,
    loanPurpose: "",
    desiredHoldingPeriod: initialAmountParam ? `${initialMonthsParam} meses` : "",
    desiredPayoffMonths: initialMonthsParam,
    desiredMonthlyPayment: "",
    preferredModality: initialModalityParam,
  });

  useEffect(() => {
    (async () => {
      try {
        if (token) {
          const data = await apiFetch(`/api/public/invite/${encodeURIComponent(token)}`, {
            authMode: "none",
          });
          if (data.companyName) setCompanyName(data.companyName);
          if (data.logoDataUrl) setLogoDataUrl(data.logoDataUrl);
          if (data.privacyPolicyText) setCustomPrivacyPolicy(data.privacyPolicyText);
          if (data.invite) {
            setForm((prev) => ({
              ...prev,
              fullName: data.invite.lead_name || prev.fullName,
              phone: data.invite.lead_phone ? maskPhone(data.invite.lead_phone) : prev.phone,
            }));
          }
        } else {
          const meta = await apiFetch("/api/public/pre-analysis", { authMode: "none" });
          if (meta.companyName) setCompanyName(meta.companyName);
          if (meta.logoDataUrl) setLogoDataUrl(meta.logoDataUrl);
          if (meta.privacyPolicyText) setCustomPrivacyPolicy(meta.privacyPolicyText);
        }
      } catch {
        // Public form remains usable
      }
    })();

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [token]);

  const setField = (key: string, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  async function handleCepChange(raw: string) {
    const masked = maskCep(raw);
    setField("cep", masked);
    const digits = masked.replace(/\D/g, "");
    if (digits.length === 8) {
      setCepLoading(true);
      try {
        const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
        if (res.ok) {
          const data = await res.json();
          if (!data.erro) {
            const composed = [data.logradouro, data.bairro, `${data.localidade} - ${data.uf}`]
              .filter(Boolean)
              .join(", ");
            setForm((prev) => ({
              ...prev,
              address: prev.address ? prev.address : composed,
            }));
          }
        }
      } catch {
        // Ignore network errors on ViaCEP
      } finally {
        setCepLoading(false);
      }
    }
  }

  async function startCamera() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setError(
        "Não foi possível abrir a câmera neste dispositivo. Você pode enviar uma foto da selfie pelo botão abaixo."
      );
    }
  }

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }

  async function captureSelfie() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const previewUrl = canvas.toDataURL("image/jpeg", 0.84);
    setSelfiePreview(previewUrl);
    stopCamera();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.84)
    );
    if (!blob) return;
    const file = new File([blob], `kyc-selfie-${Date.now()}.jpg`, { type: "image/jpeg" });
    await uploadSingleFile("kyc_selfie", file);
  }

  async function uploadSingleFile(category: string, file: File) {
    setError("");
    setUploadingCat(category);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("ownerType", "pending_pre_analysis");
      fd.append("ownerId", "0");
      fd.append("category", category);

      const res = await apiFetch<{ document: UploadedDoc }>("/api/files/upload", {
        method: "POST",
        body: fd,
        authMode: "none",
      });
      if (res.document) {
        setUploadedDocs((prev) => [...prev, res.document]);
        if (category === "kyc_selfie" && !selfiePreview) {
          setSelfiePreview(URL.createObjectURL(file));
        }
      }
    } catch (err: any) {
      setError(err.message || "Falha ao enviar arquivo.");
    } finally {
      setUploadingCat(null);
    }
  }

  async function handleFileUpload(category: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      await uploadSingleFile(category, file);
    }
  }

  function removeDoc(id: number) {
    setUploadedDocs((prev) => {
      const target = prev.find((d) => d.id === id);
      if (target?.category === "kyc_selfie") setSelfiePreview(null);
      return prev.filter((d) => d.id !== id);
    });
  }

  const cpfDigits = form.cpf.replace(/\D/g, "");
  const cpfValid = cpfDigits.length === 11 && isValidCpf(form.cpf);
  const hasKycSelfie = uploadedDocs.some((d) => d.category === "kyc_selfie");

  function validateStep(currentStep: number): string | null {
    if (currentStep === 1) {
      if (!form.fullName.trim()) return "Informe seu nome completo.";
      if (!isValidCpf(form.cpf)) return "Informe um CPF válido (os dígitos verificadores serão conferidos).";
      if (!form.phone.trim()) return "Informe seu telefone/WhatsApp.";
      if (!form.address.trim()) return "Informe seu endereço completo.";
    }
    if (currentStep === 2) {
      if (!form.monthlyIncome || Number(form.monthlyIncome) <= 0) {
        return "Informe sua renda mensal aproximada.";
      }
    }
    if (currentStep === 5) {
      if (!form.requestedAmount || Number(form.requestedAmount) <= 0) {
        return "Informe o valor que deseja emprestar.";
      }
      if (!form.loanPurpose.trim()) {
        return "Informe para qual finalidade utilizará o dinheiro.";
      }
    }
    return null;
  }

  function nextStep() {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError("");
    setStep((s) => Math.min(6, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const err1 = validateStep(1) || validateStep(2) || validateStep(5);
    if (err1) {
      setError(err1);
      return;
    }
    if (!lgpdAccepted) {
      setError(
        "Para enviar sua ficha, marque a caixa concordando com o Termo de Consentimento e Política de Privacidade (LGPD)."
      );
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const res = await apiFetch<{ protocolCode: string }>("/api/public/pre-analysis", {
        method: "POST",
        authMode: "none",
        body: JSON.stringify({
          ...form,
          inviteToken: token || null,
          referralCode: referralCodeParam || null,
          kycVerified: hasKycSelfie,
          lgpdAccepted: true,
          documentIds: uploadedDocs.map((d) => d.id),
        }),
      });
      setSubmittedProtocol(res.protocolCode);
    } catch (err: any) {
      setError(err.message || "Erro ao enviar ficha de pré-análise.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submittedProtocol) {
    return (
      <div className="auth-shell">
        <div className="auth-card" style={{ maxWidth: 520, textAlign: "center" }}>
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: "50%",
              background: "var(--success-bg)",
              color: "var(--success-text)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 16px",
            }}
          >
            <CheckCircle2 size={30} />
          </div>
          <h1 style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 800 }}>
            Ficha enviada com sucesso!
          </h1>
          <p className="text-secondary" style={{ margin: "0 0 18px" }}>
            Suas informações foram recebidas por <strong>{companyName}</strong> e já passaram pela
            pré-análise automática. Em breve retornaremos pelo seu WhatsApp.
          </p>
          <div
            className="card"
            style={{ background: "var(--bg-subtle)", padding: 14, marginBottom: 18 }}
          >
            <div className="text-xs text-muted">NÚMERO DE PROTOCOLO</div>
            <div className="mono fw-700" style={{ fontSize: 20, marginTop: 4 }}>
              {submittedProtocol}
            </div>
          </div>
          <p className="text-xs text-muted" style={{ margin: 0 }}>
            Guarde este protocolo para referência durante a negociação.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="public-shell">
      <div className="public-container">
        <div className="flex-between" style={{ marginBottom: 20 }}>
          <Link to="/" className="flex-row">
            <BrandMark logoDataUrl={activeLogo || logoDataUrl} label={branding.brandInitials} />
            <div>
              <div style={{ fontWeight: 800, fontSize: 16, letterSpacing: "-0.025em" }}>
                {branding.tradeName || companyName}
              </div>
              <div className="text-xs text-muted">
                {branding.tagline || "Pré-Análise Digital de Crédito com KYC"}
              </div>
            </div>
          </Link>
          <div className="flex-row">
            <ThemeToggleButton />
            <Link to="/" className="btn btn-ghost btn-sm">
              ← Voltar ao início
            </Link>
          </div>
        </div>

        <header style={{ marginBottom: 24 }}>
          <h1 className="page-title" style={{ fontSize: "clamp(24px, 3vw, 32px)" }}>
            Simulação e Pré-Análise de Empréstimo
          </h1>
          <p className="page-subtitle">
            Simule suas condições e preencha a ficha abaixo. Seus dados são criptografados e usados
            apenas para avaliação do seu crédito.
          </p>
          <div style={{ marginTop: 16 }}>
            <div className="flex-between text-xs text-muted" style={{ marginBottom: 6 }}>
              <span className="fw-700" style={{ color: "var(--brand-primary)" }}>
                Etapa {step} de {STEPS.length} — {STEPS[step - 1]?.label}
              </span>
              <span className="mono fw-600">{Math.round((step / STEPS.length) * 100)}%</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${(step / STEPS.length) * 100}%` }} />
            </div>
          </div>
        </header>

        {referralCodeParam && (
          <div className="alert alert-success">
            <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
            <span>
              <strong>Indicação VIP aplicada!</strong> Você chegou pelo convite{" "}
              <code className="mono fw-700">{referralCodeParam}</code> — atendimento prioritário
              garantido na análise.
            </span>
          </div>
        )}

        {/* Interactive Loan Simulator on Step 1 */}
        {step === 1 && (
          <LoanSimulator
            initialAmount={Number(form.requestedAmount) || 5000}
            initialMonths={Number(form.desiredPayoffMonths) || 6}
            initialModality={
              form.preferredModality === "juros_mensais" ? "juros_mensais" : "amortizacao"
            }
            onApply={({ amount, months, modality, estimatedInstallment }) => {
              setForm((prev) => ({
                ...prev,
                requestedAmount: String(amount),
                desiredPayoffMonths: String(months),
                desiredHoldingPeriod: `${months} meses`,
                preferredModality: modality,
                desiredMonthlyPayment: String(Math.ceil(estimatedInstallment)),
              }));
            }}
          />
        )}

        <div className="stepper">
          {STEPS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`step-pill ${step === s.id ? "active" : step > s.id ? "done" : ""}`}
              onClick={() => {
                if (s.id < step) setStep(s.id);
              }}
            >
              <div className="step-num">Etapa {s.id}</div>
              <div className="step-label">{s.label}</div>
            </button>
          ))}
        </div>

        <form className="card stack-md" onSubmit={handleSubmit}>
          {error && <div className="alert alert-danger">{error}</div>}

          {step === 1 && (
            <div className="stack-md">
              <div>
                <h2 className="card-title" style={{ fontSize: 18 }}>
                  1. Dados Pessoais
                </h2>
                <p className="text-sm text-muted" style={{ margin: "4px 0 0" }}>
                  Identificação básica com validação de CPF e busca automática de CEP.
                </p>
              </div>
              <div className="form-grid">
                <div className="form-field full">
                  <label className="form-label">Nome completo *</label>
                  <input
                    className="form-input"
                    value={form.fullName}
                    onChange={(e) => setField("fullName", e.target.value)}
                    placeholder="Ex: Maria Aparecida Silva"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">
                    CPF *{" "}
                    {cpfDigits.length === 11 && (
                      <span
                        style={{
                          marginLeft: 6,
                          color: cpfValid ? "var(--success-text)" : "var(--danger-text)",
                        }}
                      >
                        {cpfValid ? "✓ Válido" : "✗ CPF inválido"}
                      </span>
                    )}
                  </label>
                  <input
                    className="form-input mono"
                    value={form.cpf}
                    onChange={(e) => setField("cpf", maskCpf(e.target.value))}
                    placeholder="000.000.000-00"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Data de nascimento *</label>
                  <input
                    type="date"
                    className="form-input"
                    value={form.birthDate}
                    onChange={(e) => setField("birthDate", e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Telefone / WhatsApp *</label>
                  <input
                    className="form-input mono"
                    value={form.phone}
                    onChange={(e) => setField("phone", maskPhone(e.target.value))}
                    placeholder="(11) 99999-9999"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">E-mail (opcional — ofertas e recibos)</label>
                  <input
                    type="email"
                    className="form-input"
                    value={form.email}
                    onChange={(e) => setField("email", e.target.value)}
                    placeholder="seuemail@dominio.com.br"
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">
                    CEP {cepLoading && <span className="text-muted">(buscando endereço...)</span>}
                  </label>
                  <input
                    className="form-input mono"
                    value={form.cep}
                    onChange={(e) => handleCepChange(e.target.value)}
                    placeholder="00000-000"
                  />
                </div>
                <div className="form-field full">
                  <label className="form-label">Endereço completo (com número) *</label>
                  <input
                    className="form-input"
                    value={form.address}
                    onChange={(e) => setField("address", e.target.value)}
                    placeholder="Rua, número, complemento, bairro, cidade e estado"
                    required
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="stack-md">
              <div>
                <h2 className="card-title" style={{ fontSize: 18 }}>
                  2. Informações Profissionais
                </h2>
                <p className="text-sm text-muted" style={{ margin: "4px 0 0" }}>
                  Dados sobre ocupação, estabilidade e renda mensal.
                </p>
              </div>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Onde trabalha</label>
                  <input
                    className="form-input"
                    value={form.workLocation}
                    onChange={(e) => setField("workLocation", e.target.value)}
                    placeholder="Cidade/local de trabalho ou home office"
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Nome da empresa</label>
                  <input
                    className="form-input"
                    value={form.companyName}
                    onChange={(e) => setField("companyName", e.target.value)}
                    placeholder="Empresa ou nome do negócio próprio"
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Profissão ou cargo</label>
                  <input
                    className="form-input"
                    value={form.profession}
                    onChange={(e) => setField("profession", e.target.value)}
                    placeholder="Ex: Analista, Comerciante, Motorista"
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Tipo de vínculo empregatício</label>
                  <select
                    className="form-select"
                    value={form.employmentType}
                    onChange={(e) => setField("employmentType", e.target.value)}
                  >
                    <option value="CLT">Carteira Assinada (CLT)</option>
                    <option value="Servidor Público">Servidor Público</option>
                    <option value="Aposentado / Pensionista">Aposentado / Pensionista</option>
                    <option value="Empresário / PJ">Empresário / PJ</option>
                    <option value="Autônomo / MEI">Autônomo / MEI</option>
                    <option value="Informal">Trabalho Informal</option>
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label">Tempo de trabalho na empresa (descrição)</label>
                  <input
                    className="form-input"
                    value={form.employmentTime}
                    onChange={(e) => setField("employmentTime", e.target.value)}
                    placeholder="Ex: 2 anos e 6 meses"
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Tempo aproximado (em meses)</label>
                  <input
                    type="number"
                    min="0"
                    className="form-input mono"
                    value={form.employmentMonths}
                    onChange={(e) => setField("employmentMonths", e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Renda mensal líquida (R$) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input mono"
                    value={form.monthlyIncome}
                    onChange={(e) => setField("monthlyIncome", e.target.value)}
                    placeholder="Ex: 5500"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Outras fontes de renda mensais (R$)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input mono"
                    value={form.otherIncome}
                    onChange={(e) => setField("otherIncome", e.target.value)}
                    placeholder="0,00"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="stack-md">
              <div>
                <h2 className="card-title" style={{ fontSize: 18 }}>
                  3. Situação Financeira
                </h2>
                <p className="text-sm text-muted" style={{ margin: "4px 0 0" }}>
                  Informe compromissos atuais para estimarmos sua capacidade de pagamento.
                </p>
              </div>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Empréstimos existentes (quais?)</label>
                  <input
                    className="form-input"
                    value={form.existingLoans}
                    onChange={(e) => setField("existingLoans", e.target.value)}
                    placeholder="Ex: Nenhum, ou Banco X"
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Valor mensal de empréstimos existentes (R$)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input mono"
                    value={form.existingLoansMonthly}
                    onChange={(e) => setField("existingLoansMonthly", e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Financiamentos e parcelas em andamento</label>
                  <input
                    className="form-input"
                    value={form.existingFinancing}
                    onChange={(e) => setField("existingFinancing", e.target.value)}
                    placeholder="Ex: Financiamento de carro/imóvel, consórcio"
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Valor mensal de financiamentos/parcelas (R$)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input mono"
                    value={form.existingFinancingMonthly}
                    onChange={(e) => setField("existingFinancingMonthly", e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Despesas mensais aproximadas (R$)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input mono"
                    value={form.monthlyExpenses}
                    onChange={(e) => setField("monthlyExpenses", e.target.value)}
                    placeholder="Aluguel, contas, alimentação, etc."
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Capacidade de pagamento mensal (R$)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input mono"
                    value={form.statedPaymentCapacity}
                    onChange={(e) => setField("statedPaymentCapacity", e.target.value)}
                    placeholder="Quanto sobra confortavelmente por mês"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="stack-md">
              <div>
                <h2 className="card-title" style={{ fontSize: 18 }}>
                  4. Garantias
                </h2>
                <p className="text-sm text-muted" style={{ margin: "4px 0 0" }}>
                  Bens quitados em seu nome podem melhorar sua pontuação e aumentar o limite
                  sugerido.
                </p>
              </div>
              <div className="grid-3">
                <label className={`checkbox-card ${form.hasVehicle ? "checked" : ""}`}>
                  <input
                    type="checkbox"
                    checked={form.hasVehicle}
                    onChange={(e) => setField("hasVehicle", e.target.checked)}
                  />
                  <span className="fw-600">Possui veículo?</span>
                </label>
                <label className={`checkbox-card ${form.hasProperty ? "checked" : ""}`}>
                  <input
                    type="checkbox"
                    checked={form.hasProperty}
                    onChange={(e) => setField("hasProperty", e.target.checked)}
                  />
                  <span className="fw-600">Possui imóvel?</span>
                </label>
                <label className={`checkbox-card ${form.hasGoldOrOther ? "checked" : ""}`}>
                  <input
                    type="checkbox"
                    checked={form.hasGoldOrOther}
                    onChange={(e) => setField("hasGoldOrOther", e.target.checked)}
                  />
                  <span className="fw-600">Ouro ou outros bens?</span>
                </label>
              </div>

              <div className="form-grid">
                {form.hasVehicle && (
                  <div className="form-field">
                    <label className="form-label">Placa do veículo (opcional — validação FIPE)</label>
                    <input
                      className="form-input mono"
                      value={form.vehiclePlate}
                      onChange={(e) =>
                        setField("vehiclePlate", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7))
                      }
                      placeholder="Ex: ABC1D23"
                    />
                  </div>
                )}
                <div className={`form-field ${form.hasVehicle ? "" : "full"}`}>
                  <label className="form-label">Qual bem pretende oferecer como garantia?</label>
                  <input
                    className="form-input"
                    value={form.collateralDescription}
                    onChange={(e) => setField("collateralDescription", e.target.value)}
                    placeholder="Ex: Veículo Honda Civic 2019, imóvel residencial, joias em ouro, ou nenhum"
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Valor aproximado do bem (R$)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input mono"
                    value={form.collateralEstimatedValue}
                    onChange={(e) => setField("collateralEstimatedValue", e.target.value)}
                  />
                </div>
                <div className="form-field" style={{ justifyContent: "flex-end" }}>
                  <label className={`checkbox-card ${form.collateralPaidOffAndOwned ? "checked" : ""}`}>
                    <input
                      type="checkbox"
                      checked={form.collateralPaidOffAndOwned}
                      onChange={(e) => setField("collateralPaidOffAndOwned", e.target.checked)}
                    />
                    <span className="fw-600">O bem está quitado e em seu nome?</span>
                  </label>
                </div>
              </div>

              <div className="upload-box">
                <div className="flex-between flex-wrap">
                  <div>
                    <div className="fw-600">Fotos e documentos dos bens oferecidos</div>
                    <div className="text-xs text-muted">
                      Envie fotos do veículo/imóvel/bem e CRLV ou escritura (até 4 MB por arquivo).
                    </div>
                  </div>
                  <label className="btn btn-secondary btn-sm">
                    <Upload size={14} />
                    {uploadingCat === "garantia" ? "Enviando..." : "Selecionar arquivos"}
                    <input
                      type="file"
                      multiple
                      accept="image/*,.pdf"
                      style={{ display: "none" }}
                      onChange={(e) => handleFileUpload("garantia", e.target.files)}
                    />
                  </label>
                </div>
                {uploadedDocs
                  .filter((d) => d.category === "garantia")
                  .map((d) => (
                    <div key={d.id} className="file-chip">
                      <span className="flex-row">
                        <FileText size={14} /> {d.file_name}
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => removeDoc(d.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="stack-md">
              <div>
                <h2 className="card-title" style={{ fontSize: 18 }}>
                  5. Finalidade e Condições do Empréstimo
                </h2>
                <p className="text-sm text-muted" style={{ margin: "4px 0 0" }}>
                  Confirme o valor desejado e qual formato de pagamento melhor atende seu momento.
                </p>
              </div>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Qual valor deseja emprestar? (R$) *</label>
                  <input
                    type="number"
                    min="100"
                    step="0.01"
                    className="form-input mono"
                    value={form.requestedAmount}
                    onChange={(e) => setField("requestedAmount", e.target.value)}
                    placeholder="Ex: 8000"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Quanto consegue pagar mensalmente? (R$)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input mono"
                    value={form.desiredMonthlyPayment}
                    onChange={(e) => setField("desiredMonthlyPayment", e.target.value)}
                    placeholder="Ex: 1200"
                  />
                </div>
                <div className="form-field full">
                  <label className="form-label">Para qual finalidade utilizará o dinheiro? *</label>
                  <textarea
                    className="form-textarea"
                    value={form.loanPurpose}
                    onChange={(e) => setField("loanPurpose", e.target.value)}
                    placeholder="Descreva o objetivo do empréstimo (ex: capital de giro, quitação de dívidas, reforma, etc.)"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Por quanto tempo pretende ficar com o dinheiro?</label>
                  <input
                    className="form-input"
                    value={form.desiredHoldingPeriod}
                    onChange={(e) => setField("desiredHoldingPeriod", e.target.value)}
                    placeholder="Ex: 6 meses, 1 ano"
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Em quanto tempo pretende quitar? (meses)</label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    className="form-input mono"
                    value={form.desiredPayoffMonths}
                    onChange={(e) => setField("desiredPayoffMonths", e.target.value)}
                  />
                </div>

                <div className="form-field full">
                  <label className="form-label">Modalidade de pagamento preferida</label>
                  <div className="grid-2">
                    <label
                      className={`radio-option ${form.preferredModality === "amortizacao" ? "selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name="modality"
                        checked={form.preferredModality === "amortizacao"}
                        onChange={() => setField("preferredModality", "amortizacao")}
                      />
                      <div>
                        <div className="fw-700">Parcelas com juros e amortização do capital</div>
                        <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                          Cada parcela já abate parte do valor emprestado + juros até quitar tudo.
                        </div>
                      </div>
                    </label>
                    <label
                      className={`radio-option ${form.preferredModality === "juros_mensais" ? "selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name="modality"
                        checked={form.preferredModality === "juros_mensais"}
                        onChange={() => setField("preferredModality", "juros_mensais")}
                      />
                      <div>
                        <div className="fw-700">Juros mensais e o capital no final</div>
                        <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                          Paga somente os juros por mês e devolve o valor principal ao final do
                          prazo.
                        </div>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="stack-md">
              <div>
                <h2 className="card-title" style={{ fontSize: 18 }}>
                  6. Verificação de Identidade (KYC com Selfie) e Documentos
                </h2>
                <p className="text-sm text-muted" style={{ margin: "4px 0 0" }}>
                  Tire uma selfie segurando seu RG/CNH para agilizar a aprovação e aumentar sua
                  pontuação preliminar (+25 pts).
                </p>
              </div>

              {/* KYC Selfie Capture Card */}
              <div
                className="upload-box"
                style={{
                  background: hasKycSelfie ? "var(--success-bg)" : "var(--brand-soft)",
                  borderColor: hasKycSelfie ? "hsl(148, 52%, 62%)" : "var(--brand-primary)",
                }}
              >
                <div className="flex-between flex-wrap">
                  <div>
                    <div className="fw-700 flex-row">
                      <Camera size={16} /> Selfie de Verificação de Identidade (KYC)
                      {hasKycSelfie && <span className="badge badge-success">Verificada ✓</span>}
                    </div>
                    <div className="text-xs text-secondary" style={{ marginTop: 2 }}>
                      Enquadre bem o rosto em local iluminado (de preferência segurando o documento).
                    </div>
                  </div>
                  <div className="flex-row flex-wrap">
                    {!cameraOpen ? (
                      <button type="button" className="btn btn-primary btn-sm" onClick={startCamera}>
                        <Camera size={14} /> Abrir Câmera
                      </button>
                    ) : (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={stopCamera}>
                        Fechar Câmera
                      </button>
                    )}
                    <label className="btn btn-secondary btn-sm">
                      <Upload size={14} />
                      {uploadingCat === "kyc_selfie" ? "Enviando..." : "Enviar Foto"}
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        style={{ display: "none" }}
                        onChange={(e) => handleFileUpload("kyc_selfie", e.target.files)}
                      />
                    </label>
                  </div>
                </div>

                {cameraOpen && (
                  <div className="stack-sm" style={{ alignItems: "center", marginTop: 10 }}>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      style={{
                        width: "100%",
                        maxWidth: 340,
                        borderRadius: 12,
                        border: "2px solid var(--brand-primary)",
                        transform: "scaleX(-1)",
                      }}
                    />
                    <button type="button" className="btn btn-primary" onClick={captureSelfie}>
                      <Camera size={15} /> Tirar Selfie Agora
                    </button>
                  </div>
                )}

                {selfiePreview && (
                  <div className="flex-row" style={{ marginTop: 8 }}>
                    <img
                      src={selfiePreview}
                      alt="Selfie KYC"
                      style={{
                        width: 72,
                        height: 72,
                        objectFit: "cover",
                        borderRadius: 10,
                        border: "2px solid var(--success-text)",
                      }}
                    />
                    <div className="text-xs fw-600" style={{ color: "var(--success-text)" }}>
                      Selfie KYC capturada e anexada com segurança!
                    </div>
                  </div>
                )}
              </div>

              {(["identificacao", "renda", "residencia", "garantia"] as const).map((cat) => (
                <div key={cat} className="upload-box">
                  <div className="flex-between flex-wrap">
                    <div className="fw-600">{translateCategory(cat)}</div>
                    <label className="btn btn-secondary btn-sm">
                      <Upload size={14} />
                      {uploadingCat === cat ? "Enviando..." : "Anexar arquivo"}
                      <input
                        type="file"
                        multiple
                        accept="image/*,.pdf"
                        style={{ display: "none" }}
                        onChange={(e) => handleFileUpload(cat, e.target.files)}
                      />
                    </label>
                  </div>
                  {uploadedDocs
                    .filter((d) => d.category === cat)
                    .map((d) => (
                      <div key={d.id} className="file-chip">
                        <span className="flex-row">
                          <FileText size={14} /> {d.file_name}
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => removeDoc(d.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                </div>
              ))}

              <div className="card" style={{ background: "var(--bg-subtle)" }}>
                <div className="fw-700" style={{ marginBottom: 8 }}>
                  Resumo da sua solicitação
                </div>
                <div className="grid-2 text-sm">
                  <div>
                    <span className="text-muted">Nome:</span> <strong>{form.fullName}</strong>
                  </div>
                  <div>
                    <span className="text-muted">CPF:</span>{" "}
                    <strong className="mono">{form.cpf}</strong>
                  </div>
                  <div>
                    <span className="text-muted">Valor desejado:</span>{" "}
                    <strong className="mono">{formatBRL(form.requestedAmount)}</strong>
                  </div>
                  <div>
                    <span className="text-muted">Prazo pretendido:</span>{" "}
                    <strong>{form.desiredPayoffMonths} meses</strong>
                  </div>
                  <div>
                    <span className="text-muted">Selfie KYC:</span>{" "}
                    <strong>{hasKycSelfie ? "Enviada ✓" : "Não enviada"}</strong>
                  </div>
                  <div>
                    <span className="text-muted">Documentos anexados:</span>{" "}
                    <strong>{uploadedDocs.length} arquivo(s)</strong>
                  </div>
                </div>
              </div>

              <label
                className={`checkbox-card ${lgpdAccepted ? "checked" : ""}`}
                style={{ alignItems: "flex-start" }}
              >
                <input
                  type="checkbox"
                  checked={lgpdAccepted}
                  onChange={(e) => setLgpdAccepted(e.target.checked)}
                  style={{ marginTop: 3 }}
                  required
                />
                <span className="text-sm">
                  <strong>Termo de Consentimento LGPD (obrigatório):</strong> Li e concordo com a{" "}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setShowPrivacyModal(true);
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      padding: 0,
                      color: "var(--brand-primary)",
                      fontWeight: 700,
                      textDecoration: "underline",
                      cursor: "pointer",
                    }}
                  >
                    Política de Privacidade e Termo de Consentimento (Lei nº 13.709/2018)
                  </button>
                  , autorizando <strong>{companyName}</strong> a tratar meus dados pessoais,
                  financeiros, selfie KYC e documentos para análise de crédito, prevenção à fraude e
                  gestão de eventual contrato.
                </span>
              </label>

              <div className="alert alert-info">
                <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  A aprovação, limites e condições finais do empréstimo serão alinhados diretamente
                  com você após a análise. Seu consentimento LGPD fica registrado com data, hora e
                  IP.
                </span>
              </div>
            </div>
          )}

          <div
            className="flex-between"
            style={{ paddingTop: 16, borderTop: "1px solid var(--border-subtle)" }}
          >
            {step > 1 ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setError("");
                  setStep((s) => s - 1);
                }}
              >
                <ChevronLeft size={16} /> Voltar
              </button>
            ) : (
              <div />
            )}

            {step < 6 ? (
              <button type="button" className="btn btn-primary" onClick={nextStep}>
                Continuar <ChevronRight size={16} />
              </button>
            ) : (
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || !lgpdAccepted}
              >
                {submitting ? "Enviando análise..." : "Enviar Ficha de Pré-Análise"}
              </button>
            )}
          </div>
        </form>

        <DeveloperCredits variant="subtle" />
      </div>

      {/* LGPD Privacy Policy & Consent Modal (Contract Clause 11.5) */}
      {showPrivacyModal && (
        <div className="modal-backdrop" onClick={() => setShowPrivacyModal(false)}>
          <div className="modal-card stack-md" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="flex-row">
                <ShieldCheck size={18} style={{ color: "var(--brand-primary)" }} />
                <h3 className="card-title">
                  Política de Privacidade e Termo de Consentimento (LGPD)
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowPrivacyModal(false)}
              >
                Fechar
              </button>
            </div>

            <div className="stack-sm text-sm text-secondary" style={{ whiteSpace: "pre-line" }}>
              {customPrivacyPolicy ? (
                customPrivacyPolicy
              ) : (
                <>
                  <p style={{ margin: 0 }}>
                    <strong>1. Controlador dos Dados:</strong> Os dados informados nesta ficha são
                    tratados sob responsabilidade de <strong>{companyName}</strong>, nos termos da
                    Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD).
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>2. Finalidade do Tratamento:</strong> Seus dados cadastrais (nome, CPF,
                    data de nascimento, telefone, endereço), profissionais, financeiros, garantias,
                    selfie de verificação (KYC) e documentos anexados serão utilizados
                    exclusivamente para: (a) análise e proteção ao crédito; (b) prevenção à fraude e
                    verificação de identidade; (c) consulta a bureaus de crédito e bases públicas,
                    quando aplicável; (d) formalização, assinatura eletrônica, cobrança e gestão de
                    contratos eventualmente aprovados.
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>3. Armazenamento e Segurança:</strong> Os dados e documentos são
                    armazenados em ambiente criptografado com controle de acesso restrito e mantidos
                    pelo período necessário ao cumprimento de obrigações legais, regulatórias e
                    exercício regular de direitos em contrato.
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>4. Direitos do Titular:</strong> Você poderá solicitar, a qualquer
                    momento, confirmação de tratamento, acesso, correção de dados incompletos ou
                    desatualizados e eliminação de dados desnecessários, pelos canais oficiais de
                    atendimento de <strong>{companyName}</strong>.
                  </p>
                </>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setLgpdAccepted(true);
                  setShowPrivacyModal(false);
                }}
              >
                Li e Concordo com os Termos
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
