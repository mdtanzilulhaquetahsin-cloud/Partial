# Partial Fraction Calculator V1.0

A browser application built with HTML, CSS, vanilla JavaScript, and MathJax for readable LaTeX-style mathematics. The calculation engine runs locally; MathJax is loaded from a CDN for equation rendering.

## Run
Open `index.html` in a modern browser. No installation or server is required.

## Input examples
- `(2x+3)/((x-1)(x+2))`
- `(x^2+1)/((x-1)^2(x+2))`
- `(x^3+1)/(x^2-1)`

## V1 scope and limitations
- Supports the variable `x`, numeric constants, parentheses, unary signs, `+ - * / ^`, and implicit multiplication.
- Exponents must be integer constants (absolute value at most 12).
- Converts expressions into rational polynomial functions.
- Uses rational-root-theorem candidates to factor the denominator into rational linear factors.
- Handles repeated linear factors, polynomial division, coefficient solving, and remainder verification.
- Does not yet support irreducible quadratic factors, irrational roots, symbolic parameters, multiple variables, or general polynomial GCD cancellation.
- Floating-point arithmetic is used, so this is a learning-oriented V1 rather than a computer algebra system.

## Run the automated engine tests

With Node.js installed, run:

```bash
node test.js
```

The included tests cover proper and improper fractions, distinct and repeated linear factors, non-monic denominators, and rejection of malformed or unsupported inputs.


## Mathematical formatting
The solution steps are rendered using MathJax (TeX/LaTeX notation). An internet connection is needed to load the MathJax renderer; the algebra engine itself runs in the browser.
