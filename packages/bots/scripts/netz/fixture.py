"""B7 · Prüfzustände für `sknn.ts` als kleine Fixture (packages/bots/test/fixtures/netz-zustaende.json).

Läuft in der Umgebung des Forschungsprojekts (`Schafkopf_ML`), liest dort nur:

    cd Schafkopf_ML && PYTHONPATH=src .venv/bin/python \
        ../Schafkopf_App/packages/bots/scripts/netz/fixture.py \
        models/p13/zustaende.json models/seed1-ende.pt > netz-zustaende.json

`zustaende.*` erzeugt `scripts/p13_export.py zustaende` (Agent gegen 3× Heuristik, PyTorch-Logits).
Übernommen werden je Netz die ersten N Zustände (dünn besetzte Eingabe, Maske) mit den Logits der
auf int8 gerundeten Gewichte; für den Hilfskopf rechnet dieses Skript die Logits mit denselben
gerundeten Gewichten nach (der Export legt sie nur für fp32 ab).
"""

import base64
import json
import sys
from pathlib import Path

import numpy as np
import torch

sys.path.insert(0, str(Path.cwd() / "scripts"))
from p13_export import degrade, load_nets  # noqa: E402

N_PLAY, N_BID = 100, 50

meta_path, model_path = Path(sys.argv[1]), Path(sys.argv[2])
meta = json.loads(meta_path.read_text())
blob = meta_path.with_suffix(".bin").read_bytes()


def part(kind: str, name: str) -> np.ndarray:
    t = meta["sets"][kind]["teile"][name]
    n = int(np.prod(t["shape"]))
    arr = np.frombuffer(blob, dtype=t["dtype"], count=n, offset=t["offset"])
    return arr.reshape(t["shape"])


def b64(a: np.ndarray) -> str:
    return base64.b64encode(np.ascontiguousarray(a, dtype=np.float32).tobytes()).decode()


_, play, _ = load_nets(model_path)
play8 = degrade(play, "int8")
out = {"quelle": f"{meta['modell']} zustaende seed {meta['seed']}", "sets": {}}
for kind, n in (("play", N_PLAY), ("bid", N_BID)):
    obs = part(kind, "obs")[:n]
    mask = part(kind, "mask")[:n]
    lg = part(kind, "logits_int8")[:n]
    states = []
    for i in range(n):
        nz = np.nonzero(obs[i])[0]
        states.append({"idx": nz.tolist(), "val": b64(obs[i][nz]), "mask": np.nonzero(mask[i])[0].tolist()})
    entry = {"dim": int(obs.shape[1]), "states": states, "logits_int8": b64(lg)}
    if kind == "play":
        with torch.no_grad():
            aux = play8(torch.from_numpy(obs.copy()))[1].reshape(n, -1).numpy()
        entry["aux_int8"] = b64(aux)
    out["sets"][kind] = entry
json.dump(out, sys.stdout)
