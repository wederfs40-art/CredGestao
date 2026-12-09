import React from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
  Zap,
} from "lucide-react";
import LoanSimulator from "../components/LoanSimulator";
import BrandMark from "../components/BrandMark";
import ThemeToggleButton from "../components/ThemeToggleButton";
import DeveloperCredits from "../components/DeveloperCredits";
import { useBranding } from "../lib/theme";

export default function HomePage() {
  const navigate = useNavigate();
  const { branding, activeLogo } = useBranding();

  function handleContinueSimulation(values: {
    amount: number;
    months: number;
    modality: "amortizacao" | "juros_mensais";
  }) {
    const params = new URLSearchParams({
      amount: String(values.amount),
      months: String(values.months),
      modality: values.modality,
    });
    navigate(`/pre-analise?${params.toString()}`);
  }

  return (
    <div className="lp-page">
      {/* Top Navbar */}
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <Link to="/" className="flex-row" aria-label="Início">
            <BrandMark logoDataUrl={activeLogo} label={branding.brandInitials} />
            <div>
              <div className="fw-700" style={{ fontSize: 17, letterSpacing: "-0.03em", lineHeight: 1.1 }}>
                {branding.tradeName}
              </div>
              <div className="text-xs text-muted">{branding.tagline}</div>
            </div>
          </Link>

          <nav className="lp-nav-links" aria-label="Navegação principal">
            <a href="#simulador">Simulador</a>
            <a href="#como-funciona">Como funciona</a>
            <a href="#vantagens">Portal do Cliente</a>
          </nav>

          <div className="flex-row">
            <ThemeToggleButton />
            <Link to="/admin" className="btn btn-ghost btn-sm">
              <Lock size={14} /> Área do Gestor
            </Link>
            <Link to="/pre-analise" className="btn btn-primary btn-sm">
              Pedir Crédito <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Split — Adapts dynamically across the 5 White-Label structural layouts */}
      <section className="lp-hero" id="simulador">
        <div className="lp-hero-inner">
          <div className="lp-hero-copy">
            <h1 className="lp-hero-title">
              Crédito pessoal simples, transparente e do seu jeito.
            </h1>
            <p className="lp-hero-subtitle">
              Simule em segundos, envie sua ficha pelo celular com selfie e acompanhe cada parcela,
              contrato assinado e pagamento via PIX em um só lugar.
            </p>

            <div className="flex-row flex-wrap lp-hero-actions" style={{ gap: 12 }}>
              <Link to="/pre-analise" className="btn btn-primary btn-lg">
                Fazer minha pré-análise <ArrowRight size={17} />
              </Link>
              <a href="#como-funciona" className="btn btn-secondary btn-lg">
                Como funciona
              </a>
            </div>

            <div className="lp-trust-row">
              <div className="lp-trust-item">
                <CheckCircle2 size={17} style={{ color: "var(--brand-mint)" }} />
                100% online com KYC
              </div>
              <div className="lp-trust-item">
                <CheckCircle2 size={17} style={{ color: "var(--brand-mint)" }} />
                Assinatura na tela SHA-256
              </div>
              <div className="lp-trust-item">
                <CheckCircle2 size={17} style={{ color: "var(--brand-mint)" }} />
                Parcelas via PIX na hora
              </div>
            </div>
          </div>

          <div className="lp-hero-sim">
            <LoanSimulator
              variant="hero"
              initialAmount={5000}
              initialMonths={6}
              ctaLabel="Continuar com esta simulação"
              onApply={handleContinueSimulation}
            />
          </div>
        </div>
      </section>

      {/* Como Funciona — 3 Passos Diretos (Fácil.com.br DNA) */}
      <section className="lp-section" id="como-funciona">
        <div className="lp-section-header" style={{ maxWidth: 620, marginBottom: 38 }}>
          <div className="lp-kicker">Sem complicação</div>
          <h2 className="lp-heading">Do pedido ao dinheiro na conta em 3 passos simples.</h2>
          <p className="text-secondary" style={{ margin: 0, fontSize: 15.5 }}>
            Tudo feito pelo celular ou computador, com acompanhamento em tempo real pelo WhatsApp e
            no seu portal exclusivo.
          </p>
        </div>

        <div className="grid-3">
          <div className="lp-step-card">
            <div className="lp-step-num">01</div>
            <h3 className="card-title" style={{ fontSize: 18 }}>
              Simule e envie sua ficha
            </h3>
            <p className="text-secondary" style={{ margin: 0 }}>
              Escolha o valor, o prazo e preencha seus dados com busca automática de CEP e selfie de
              verificação KYC.
            </p>
          </div>

          <div className="lp-step-card">
            <div className="lp-step-num">02</div>
            <h3 className="card-title" style={{ fontSize: 18 }}>
              Análise inteligente e clara
            </h3>
            <p className="text-secondary" style={{ margin: 0 }}>
              Avaliamos seu perfil com score interno de 0 a 1.000 e enviamos a proposta personalizada
              diretamente para você.
            </p>
          </div>

          <div className="lp-step-card">
            <div className="lp-step-num">03</div>
            <h3 className="card-title" style={{ fontSize: 18 }}>
              Assine no celular e pague com PIX
            </h3>
            <p className="text-secondary" style={{ margin: 0 }}>
              Assine o contrato digitalmente com certificado SHA-256 e gerencie todas as parcelas,
              recibos PDF e códigos PIX no seu portal.
            </p>
          </div>
        </div>
      </section>

      {/* Showcase Editorial (Nubank DNA) */}
      <div className="lp-section-alt">
        <section className="lp-section" id="vantagens">
          <div className="nu-showcase-grid">
            <div className="nu-card-stage">
              <div className="nu-credit-card" aria-label={`Cartão virtual ${branding.tradeName}`}>
                <div className="flex-between">
                  <div className="flex-row">
                    <BrandMark
                      logoDataUrl={activeLogo}
                      label={branding.brandInitials}
                      inverse
                      size={32}
                    />
                    <span style={{ fontWeight: 800, fontSize: 17, letterSpacing: "-0.03em" }}>
                      {branding.tradeName}
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "4px 10px",
                      borderRadius: 999,
                      background: "rgba(255,255,255,0.16)",
                    }}
                  >
                    CRÉDITO DIGITAL
                  </span>
                </div>

                <div className="nu-card-chip" />

                <div className="flex-between" style={{ alignItems: "flex-end" }}>
                  <div>
                    <div style={{ fontSize: 11, opacity: 0.72, letterSpacing: "0.06em" }}>
                      LIMITE PRÉ-APROVADO
                    </div>
                    <div className="mono" style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>
                      R$ 15.000,00
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 11, opacity: 0.72 }}>SCORE INTERNO</div>
                    <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: "#5ef5be" }}>
                      860 / 1.000
                    </div>
                  </div>
                </div>
              </div>

              <div className="nu-mini-status">
                <div className="flex-row">
                  <div className="kpi-icon mint">
                    <QrCode size={18} />
                  </div>
                  <div>
                    <div className="fw-700 text-sm">PIX Copia e Cola Instantâneo</div>
                    <div className="text-xs text-muted">Baixa automática + recibo em PDF</div>
                  </div>
                </div>
                <span className="badge badge-success">Ativo</span>
              </div>
            </div>

            <div className="stack-lg">
              <div>
                <div className="lp-kicker">Controle na palma da mão</div>
                <h2 className="lp-heading">
                  Um portal exclusivo para acompanhar seu crédito sem surpresas.
                </h2>
                <p className="text-secondary" style={{ margin: 0, fontSize: 15.5 }}>
                  Cada cliente aprovado recebe um link individual protegido por CPF e PIN de 6
                  dígitos — instalável como aplicativo no Android e iOS.
                </p>
              </div>

              <div className="grid-2">
                <div className="card" style={{ padding: 20 }}>
                  <div className="kpi-icon purple" style={{ marginBottom: 12 }}>
                    <FileCheck2 size={18} />
                  </div>
                  <div className="fw-700" style={{ marginBottom: 4 }}>
                    Assinatura digital válida
                  </div>
                  <div className="text-sm text-secondary">
                    Assine na tela com registro de IP, data e hash criptográfico SHA-256 no PDF.
                  </div>
                </div>

                <div className="card" style={{ padding: 20 }}>
                  <div className="kpi-icon mint" style={{ marginBottom: 12 }}>
                    <Zap size={18} />
                  </div>
                  <div className="fw-700" style={{ marginBottom: 4 }}>
                    Pagamento PIX sem fila
                  </div>
                  <div className="text-sm text-secondary">
                    Gere QR Code atualizado na hora em qualquer parcela e baixe o recibo
                    instantaneamente.
                  </div>
                </div>

                <div className="card" style={{ padding: 20 }}>
                  <div className="kpi-icon purple" style={{ marginBottom: 12 }}>
                    <ShieldCheck size={18} />
                  </div>
                  <div className="fw-700" style={{ marginBottom: 4 }}>
                    Transparência total
                  </div>
                  <div className="text-sm text-secondary">
                    Veja saldo devedor atualizado, parcelas pagas, próximas datas e contratos
                    anteriores.
                  </div>
                </div>

                <div className="card" style={{ padding: 20 }}>
                  <div className="kpi-icon mint" style={{ marginBottom: 12 }}>
                    <Smartphone size={18} />
                  </div>
                  <div className="fw-700" style={{ marginBottom: 4 }}>
                    Experiência de app (PWA)
                  </div>
                  <div className="text-sm text-secondary">
                    Funciona perfeitamente no celular e pode ser adicionado à tela inicial com um
                    toque.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Vibrant Purple CTA */}
      <section className="lp-section">
        <div className="lp-cta-banner">
          <div style={{ maxWidth: 580 }}>
            <h2
              style={{
                margin: "0 0 10px",
                fontSize: "clamp(26px, 3vw, 36px)",
                fontWeight: 800,
                letterSpacing: "-0.035em",
                lineHeight: 1.12,
              }}
            >
              Faça sua pré-análise agora em poucos minutos.
            </h2>
            <p style={{ margin: 0, fontSize: 15.5, color: "rgba(255,255,255,0.86)" }}>
              Sem compromisso e sem burocracia. Preencha sua ficha digital e receba o retorno direto
              no seu WhatsApp.
            </p>
          </div>

          <div className="flex-row flex-wrap">
            <Link to="/pre-analise" className="btn btn-white btn-lg">
              Começar pré-análise <ArrowRight size={17} />
            </Link>
            <Link
              to="/admin"
              className="portal-hero-btn"
              style={{ padding: "14px 22px", fontSize: 14.5 }}
            >
              <Lock size={15} /> Painel Administrativo
            </Link>
          </div>
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <div className="flex-row">
            <BrandMark logoDataUrl={activeLogo} label={branding.brandInitials} size={36} />
            <div>
              <div className="fw-700 text-sm">
                {branding.tradeName}
                {branding.legalName && branding.legalName !== branding.tradeName
                  ? ` • ${branding.legalName}`
                  : ""}
              </div>
              <div className="text-xs text-muted">
                {[
                  branding.cnpj ? `CNPJ ${branding.cnpj}` : "",
                  branding.officialAddress || "",
                  branding.tagline || "Plataforma digital de gestão de crédito pessoal",
                ]
                  .filter(Boolean)
                  .join(" • ")}
              </div>
            </div>
          </div>

          <div className="flex-row flex-wrap text-sm text-secondary" style={{ gap: 20 }}>
            <Link to="/pre-analise">Pré-Análise de Crédito</Link>
            <Link to="/documentacao">Manual do Sistema</Link>
            <Link to="/admin">Área do Gestor</Link>
          </div>
        </div>
      </footer>
      <DeveloperCredits variant="bar" />
    </div>
  );
}
