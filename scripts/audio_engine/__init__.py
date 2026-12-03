"""B6+ v5 Cinema Audio Engine (real sampled instruments + physical plucked strings + foley/SFX @ 48 kHz).
Audio core adapted from lemomo-ai/lemo-opuscar under MIT License (see LICENSE_MIT_LEMO_OPUSCAR.txt).
"""
from . import sfx, pluck, sampler

__all__ = ["sfx", "pluck", "sampler"]
