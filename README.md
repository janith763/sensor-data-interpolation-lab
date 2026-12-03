# Interpolation Lab — Full Stack Project

A presentation-ready full-stack implementation of **Numerical Prediction of Sensor Data Using Equal and Unequal Interval Interpolation**.

## Stack
- Frontend: React + Vite + Recharts
- Backend: Python + FastAPI + NumPy
- Methods: Newton forward/backward finite differences and Newton divided differences
- Metrics: absolute error, MAE, RMSE

## Run in VS Code

### 1. Start backend
Open a terminal in the project root:

```bash
cd backend
python -m venv .venv
```

Activate the environment:
- Windows: `.venv\Scripts\activate`
- macOS/Linux: `source .venv/bin/activate`

Install and run:
```bash
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Backend: http://127.0.0.1:8000  
API docs: http://127.0.0.1:8000/docs

### 2. Start frontend
Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (usually http://localhost:5173).

## Demo
Click **Load project demo** and then **Run analysis**. The demo uses the synthetic temperature series in the capstone presentation:
`T(t) = 22 + 5 sin(πt/12)`.

The sample values and metrics are illustrative calculations on synthetic data, not experimental sensor measurements.

## API
- `GET /api/health`
- `POST /api/analyze`

Example request:
```json
{
  "readings": [{"x": 0, "y": 22}, {"x": 2, "y": 24.5}, {"x": 4, "y": 26.3301}],
  "targets": [1, 3],
  "actual": [23.2941, 25.5355],
  "method": "auto",
  "order": null
}
```

## Notes
- Use **Auto detect** to route equally spaced readings to Newton forward/backward and irregular readings to divided differences.
- For unequal intervals, Newton divided differences are used.
- If actual values are omitted, prediction is still available; error metrics are returned as null.
- Interpolation estimates values within/near the known range. High-degree polynomials can oscillate and amplify noise.
