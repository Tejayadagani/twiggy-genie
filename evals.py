"""Backward-compatible entry point delegating to eval/run_evals.py."""
from eval.run_evals import run

if __name__ == "__main__":
    run()
