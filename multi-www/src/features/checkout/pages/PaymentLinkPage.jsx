import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { paymentApi } from "../../../lib/api/payment.api";

export default function PaymentLinkPage() {
  const { token } = useParams();
  const formRef = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    paymentApi
      .getPayLinkData(token)
      .then(setData)
      .catch((err) => {
        const status = err?.response?.status;
        const detail = err?.response?.data?.detail;
        if (status === 404) setError("Ce lien de paiement est invalide ou introuvable.");
        else if (status === 410) setError("Ce lien de paiement a expiré.");
        else if (status === 409) setError(detail || "Ce paiement a déjà été effectué.");
        else setError("Une erreur est survenue. Veuillez réessayer plus tard.");
      });
  }, [token]);

  useEffect(() => {
    if (data && formRef.current) {
      const timer = setTimeout(() => formRef.current.submit(), 1500);
      return () => clearTimeout(timer);
    }
  }, [data]);

  return (
    <div style={styles.page}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

      <div style={styles.card}>
        {!data && !error && (
          <>
            <div style={styles.spinner} />
            <h1 style={styles.title}>Chargement…</h1>
          </>
        )}

        {data && (
          <>
            <div style={styles.spinner} />
            <h1 style={styles.title}>Redirection vers MaishaPay…</h1>
            <p style={styles.sub}>Commande #{data.order_ref}</p>
            <div style={styles.amount}>
              {data.amount} {data.currency}
            </div>
            <p style={styles.sub}>
              Vous allez être redirigé vers la page de paiement sécurisé MaishaPay.
            </p>
            <form ref={formRef} method="POST" action={data.checkout_url}>
              <input type="hidden" name="public_key"            value={data.public_key} />
              <input type="hidden" name="amount"                value={data.amount} />
              <input type="hidden" name="currency"              value={data.currency} />
              <input type="hidden" name="transaction_reference" value={data.transaction_reference} />
              <input type="hidden" name="callback_url"          value={data.callback_url} />
              <input type="hidden" name="return_url"            value={data.return_url} />
              <input type="hidden" name="mode"                  value={data.gateway_mode} />
              <input type="hidden" name="chanel"                value="mobile_money" />
              <input type="hidden" name="description"           value={data.description} />
              <noscript>
                <button type="submit" style={styles.btn}>Cliquer pour payer</button>
              </noscript>
            </form>
            <p style={styles.hint}>Lien sécurisé</p>
          </>
        )}

        {error && (
          <>
            <div style={{ fontSize: 36, marginBottom: 16 }}>⚠️</div>
            <h1 style={styles.title}>Lien invalide</h1>
            <p style={{ ...styles.sub, marginTop: 8 }}>{error}</p>
          </>
        )}
      </div>
    </div>
  );
}

const styles = {
  page: {
    margin: 0,
    fontFamily: "Arial, Helvetica, sans-serif",
    background: "#f6f7f9",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "100vh",
  },
  card: {
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 10,
    padding: "40px 32px",
    maxWidth: 400,
    width: "94%",
    textAlign: "center",
  },
  spinner: {
    width: 40,
    height: 40,
    border: "3px solid #e5e7eb",
    borderTopColor: "#111827",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
    margin: "0 auto 20px",
  },
  title: { fontSize: 18, color: "#111827", margin: "0 0 8px" },
  sub:   { fontSize: 13, color: "#6b7280", margin: "0 0 6px" },
  amount: { fontSize: 22, fontWeight: 700, color: "#111827", margin: "16px 0" },
  btn: {
    marginTop: 20,
    background: "#111827",
    color: "#fff",
    border: "none",
    padding: "12px 28px",
    fontSize: 13,
    cursor: "pointer",
    borderRadius: 4,
  },
  hint: { fontSize: 12, color: "#9ca3af", fontFamily: "monospace", marginTop: 16 },
};
