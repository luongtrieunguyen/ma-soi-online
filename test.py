import csv
from pathlib import Path
import numpy as np

TOL_VAR = 1e-12
DEFAULT_SEED = 2026

def fit_ols(x, y):
    """Khop tuyen tinh y = alpha + beta * x bang cong thuc dinh tam (float64)."""
    x = np.asarray(x, dtype=np.float64)
    y = np.asarray(y, dtype=np.float64)

    if x.ndim != 1 or y.ndim != 1 or x.size != y.size:
        raise ValueError("x va y phai la vector 1 chieu cung do dai.")
    if x.size < 2:
        raise ValueError("Can it nhat 2 quan sat de khop tuyen tinh.")
    if not (np.all(np.isfinite(x)) and np.all(np.isfinite(y))):
        raise ValueError("Du lieu chua NaN hoac Inf - dung thuat toan.")

    x_mean = np.mean(x, dtype=np.float64)
    y_mean = np.mean(y, dtype=np.float64)
    dx = x - x_mean
    dy = y - y_mean

    s_xx = np.sum(dx * dx, dtype=np.float64)
    scale = max(1.0, float(np.max(np.abs(x))))
    if s_xx <= TOL_VAR * (scale ** 2):
        raise ValueError(f"Suy bien: S_xx = {s_xx:.3e} <= nguong cho phep.")

    s_xy = np.sum(dx * dy, dtype=np.float64)
    beta = float(s_xy / s_xx)
    alpha = float(y_mean - beta * x_mean)

    if not (np.isfinite(alpha) and np.isfinite(beta)):
        raise ValueError("Nghiem thu duoc chua NaN/Inf - dung thuat toan.")

    y_hat = alpha + beta * x
    residuals = y - y_hat

    return {
        "alpha": alpha,
        "beta": beta,
        "y_hat": y_hat,
        "residuals": residuals,
        "s_xx": float(s_xx),
        "n": int(x.size),
    }


def predict_ols(x, alpha, beta):
    """Du doan y_hat = alpha + beta * x tren tap moi."""
    x = np.asarray(x, dtype=np.float64)
    if not np.all(np.isfinite(x)):
        raise ValueError("Dau vao du doan chua NaN hoac Inf.")
    return float(alpha) + float(beta) * x


def fit_ols_reference(x, y):
    """Doi chung bang bo giai SVD cua thu vien numpy.linalg.lstsq."""
    x = np.asarray(x, dtype=np.float64)
    y = np.asarray(y, dtype=np.float64)
    A = np.column_stack([np.ones_like(x), x])
    coef, _, _, _ = np.linalg.lstsq(A, y, rcond=None)
    return float(coef[0]), float(coef[1])


def run_verification(output_csv="results/verification_ols.csv", seed=DEFAULT_SEED):
    """Chay kiem chung khong nhieu & co nhieu, xuat ket qua ra file CSV."""
    x = [1, 3, 5]
    x = np.asarray(x, dtype=np.float64)
    alpha_true, beta_true = 1.0, 2.0

    # 1. Kiem chung khong nhieu (Exact)
    y_exact = alpha_true + beta_true * x
    res_exact = fit_ols(x, y_exact)
    ref_a_ex, ref_b_ex = fit_ols_reference(x, y_exact)

    # 2. Kiem chung co nhieu (Noisy voi seed = 2026)
    rng = np.random.default_rng(seed)
    y_noisy = alpha_true + beta_true * x + rng.normal(0.0, 0.1, size=x.size)
    res_noisy = fit_ols(x, y_noisy)
    ref_a_ns, ref_b_ns = fit_ols_reference(x, y_noisy)

    rows = [
        {
            "case": "exact_y_1_plus_2x",
            "alpha": f"{res_exact['alpha']:.16g}",
            "beta": f"{res_exact['beta']:.16g}",
            "err_alpha_true": f"{abs(res_exact['alpha'] - alpha_true):.3e}",
            "err_beta_true": f"{abs(res_exact['beta'] - beta_true):.3e}",
            "err_alpha_lib": f"{abs(res_exact['alpha'] - ref_a_ex):.3e}",
            "err_beta_lib": f"{abs(res_exact['beta'] - ref_b_ex):.3e}",
            "residual_norm2": f"{np.linalg.norm(res_exact['residuals']):.3e}",
            "residual_max": f"{np.max(np.abs(res_exact['residuals'])):.3e}",
        },
        {
            "case": f"noisy_y_1_plus_2x_seed_{seed}",
            "alpha": f"{res_noisy['alpha']:.16g}",
            "beta": f"{res_noisy['beta']:.16g}",
            "err_alpha_true": f"{abs(res_noisy['alpha'] - alpha_true):.3e}",
            "err_beta_true": f"{abs(res_noisy['beta'] - beta_true):.3e}",
            "err_alpha_lib": f"{abs(res_noisy['alpha'] - ref_a_ns):.3e}",
            "err_beta_lib": f"{abs(res_noisy['beta'] - ref_b_ns):.3e}",
            "residual_norm2": f"{np.linalg.norm(res_noisy['residuals']):.3e}",
            "residual_max": f"{np.max(np.abs(res_noisy['residuals'])):.3e}",
        },
    ]

    out_path = Path(output_csv)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    print(f"Da xuat bang kiem chung thanh cong tai: {out_path}")
    for r in rows:
        print(
            f"[{r['case']}] err_alpha_true={r['err_alpha_true']}, "
            f"err_beta_true={r['err_beta_true']}, residual_max={r['residual_max']}"
        )


def test_degenerate_case():
    """Kiem tra chan suy bien khi x khong doi (x = [5, 5, 5, 5])."""
    try:
        fit_ols([5, 5, 5, 5], [1, 2, 3, 4])
    except ValueError as err:
        print(f"[TEST SUY BIEN PASS] Da bat dung loi: {err}")


if __name__ == "__main__":
    run_verification()
