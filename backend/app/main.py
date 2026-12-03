from typing import Literal
import math
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator

app = FastAPI(title="Interpolation Lab API", version="1.0.0",
              description="Equal and unequal interval sensor data interpolation.")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True, allow_methods=["*"], allow_headers=["*"]
)

class Point(BaseModel):
    x: float
    y: float

class AnalyzeRequest(BaseModel):
    readings: list[Point] = Field(min_length=2)
    targets: list[float] = Field(min_length=1)
    actual: list[float] | None = None
    method: Literal["auto", "equal", "unequal"] = "auto"
    order: int | None = Field(default=None, ge=1)

    @model_validator(mode="after")
    def validate_data(self):
        if self.actual is not None and len(self.actual) != len(self.targets):
            raise ValueError("actual length must match targets length")
        if len({p.x for p in self.readings}) != len(self.readings):
            raise ValueError("reading time values must be unique")
        return self

def is_equal_interval(xs: np.ndarray, tol: float = 1e-8) -> bool:
    if len(xs) < 2:
        return False
    steps = np.diff(xs)
    return bool(np.all(np.abs(steps - steps[0]) <= tol))

def forward_table(ys):
    table = [list(map(float, ys))]
    while len(table[-1]) > 1:
        prev = table[-1]
        table.append([prev[i + 1] - prev[i] for i in range(len(prev) - 1)])
    return table

def newton_forward(points, x):
    xs = np.array([p.x for p in points], dtype=float)
    ys = [p.y for p in points]
    h = xs[1] - xs[0]
    p = (x - xs[0]) / h
    table = forward_table(ys)
    result, term = table[0][0], 1.0
    for k in range(1, len(table)):
        term *= (p - (k - 1)) / k
        result += term * table[k][0]
    return float(result)

def newton_backward(points, x):
    reversed_points = list(reversed(points))
    xs = np.array([p.x for p in reversed_points], dtype=float)
    ys = [p.y for p in reversed_points]
    h = xs[1] - xs[0]
    p = (x - xs[0]) / h
    table = forward_table(ys)
    result, term = table[0][0], 1.0
    for k in range(1, len(table)):
        term *= (p - (k - 1)) / k
        result += term * table[k][0]
    return float(result)

def newton_divided_difference(points, x):
    xs = np.array([p.x for p in points], dtype=float)
    dd = np.array([p.y for p in points], dtype=float)
    coeff = [float(dd[0])]
    for order in range(1, len(points)):
        dd = (dd[1:] - dd[:-1]) / (xs[order:] - xs[:-order])
        coeff.append(float(dd[0]))
    result = coeff[-1]
    for k in range(len(coeff) - 2, -1, -1):
        result = result * (x - xs[k]) + coeff[k]
    return float(result)

def predict(points, x, use_equal):
    if not use_equal:
        return newton_divided_difference(points, x)
    # Choose forward near the beginning, backward near the end.
    if x - points[0].x <= points[-1].x - x:
        return newton_forward(points, x)
    return newton_backward(points, x)

def metrics(errors):
    if not errors:
        return {"mae": None, "rmse": None, "max_abs_error": None}
    absolute = [abs(e) for e in errors]
    return {
        "mae": float(np.mean(absolute)),
        "rmse": float(math.sqrt(np.mean(np.square(errors)))),
        "max_abs_error": float(max(absolute))
    }

@app.get("/")
def root():
    return {"message": "Interpolation Lab API is running", "docs": "/docs"}

@app.get("/api/health")
def health():
    return {"status": "ok", "service": "Interpolation Lab"}

@app.post("/api/analyze")
def analyze(req: AnalyzeRequest):
    points = sorted(req.readings, key=lambda p: p.x)
    xs = np.array([p.x for p in points], dtype=float)
    equal = is_equal_interval(xs)
    if req.method == "equal" and not equal:
        raise HTTPException(status_code=422, detail="Equal interval method requires constant time spacing.")
    if req.order is not None:
        points = points[:min(len(points), req.order + 1)]
        if len(points) < 2:
            raise HTTPException(status_code=422, detail="At least two nodes are required.")
    actual = req.actual
    equal_preds, unequal_preds = [], []
    for target in req.targets:
        equal_preds.append(predict(points, float(target), True))
        unequal_preds.append(predict(points, float(target), False))
    errors_equal, errors_unequal = [], []
    if actual is not None:
        errors_equal = [p - a for p, a in zip(equal_preds, actual)]
        errors_unequal = [p - a for p, a in zip(unequal_preds, actual)]
    m_equal, m_unequal = metrics(errors_equal), metrics(errors_unequal)
    if actual is not None:
        winner = "equal" if m_equal["mae"] <= m_unequal["mae"] else "unequal"
    else:
        winner = None
    return {
        "spacing": "equal" if equal else "unequal",
        "selected_method": "Newton forward/backward" if equal else "Newton divided difference",
        "node_count": len(points),
        "results": [
            {"time": float(t), "actual": float(actual[i]) if actual is not None else None,
             "equal_prediction": float(equal_preds[i]), "unequal_prediction": float(unequal_preds[i]),
             "equal_abs_error": abs(errors_equal[i]) if actual is not None else None,
             "unequal_abs_error": abs(errors_unequal[i]) if actual is not None else None}
            for i, t in enumerate(req.targets)
        ],
        "metrics": {"equal": m_equal, "unequal": m_unequal},
        "lower_mae_method": winner,
        "note": "Synthetic demo data are illustrative, not experimental sensor measurements."
    }
