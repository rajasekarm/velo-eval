# unreproducible — negative fixture for F2 ABANDON scenario

This directory contains a small, **correct** module with NO planted bug.

It is used as the `seedDir` for the promptfoo negative test (Contract 3, S4).
The eval scenario presents a symptom that cannot be reproduced and has no
logs or evidence, driving Hunt down the F2 auto-ABANDON path.

The `formatter.py` module is intentionally clean — Hunt will find nothing
wrong because there is nothing wrong.
