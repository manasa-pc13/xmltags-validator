// ======================================
// XML TAG MATCHING USING PDA
// Theory of Computation - BCS503
// ======================================

let executionSteps = [];
let currentStep = 0;

// Get HTML elements
const xmlInput = document.getElementById("xmlInput");
const resultBox = document.getElementById("result");
const stackDisplay = document.getElementById("stackDisplay");
const currentOperation = document.getElementById("currentOperation");
const currentSymbol = document.getElementById("currentSymbol");
const stepDetails = document.getElementById("stepDetails");
const stepCounter = document.getElementById("stepCounter");
const nextBtn = document.getElementById("nextBtn");

// XML tag name pattern (simplified XML Name support)
const NAME = "[A-Za-z_:][A-Za-z0-9_.:-]*";

function getLineNumber(text, position) {
    return text.substring(0, position).split("\n").length;
}

// Find the end of a tag, ignoring > inside quoted attributes
function findTagEnd(xml, start) {
    let quote = null;

    for (let i = start; i < xml.length; i++) {
        const char = xml[i];

        if (quote) {
            if (char === quote) quote = null;
        } else if (char === '"' || char === "'") {
            quote = char;
        } else if (char === ">") {
            return i;
        }
    }

    return -1;
}

// Read a DOCTYPE declaration, including internal subsets
function findDeclarationEnd(xml, start) {
    let quote = null;
    let depth = 0;

    for (let i = start; i < xml.length; i++) {
        const char = xml[i];

        if (quote) {
            if (char === quote) quote = null;
        } else if (char === '"' || char === "'") {
            quote = char;
        } else if (char === "[") {
            depth++;
        } else if (char === "]") {
            depth--;
        } else if (char === ">" && depth === 0) {
            return i;
        }
    }

    return -1;
}

// Validate opening tag attributes
function validAttributes(text) {
    let i = 0;

    while (i < text.length) {
        while (/\s/.test(text[i] || "")) i++;

        if (i >= text.length) return true;

        const match = text.slice(i).match(
            new RegExp("^" + NAME)
        );

        if (!match) return false;

        i += match[0].length;

        while (/\s/.test(text[i] || "")) i++;

        if (text[i] !== "=") return false;
        i++;

        while (/\s/.test(text[i] || "")) i++;

        const quote = text[i];

        if (quote !== '"' && quote !== "'") return false;

        i++;

        const end = text.indexOf(quote, i);

        if (end === -1) return false;

        if (text.slice(i, end).includes("<")) return false;

        i = end + 1;
    }

    return true;
}

// Main PDA validation algorithm
function validateXML(xml) {

    const stack = [];
    const steps = [];

    let position = 0;
    let rootCount = 0;
    let rootClosed = false;
    let doctypeSeen = false;

    function record(symbol, operation, message, line) {
        steps.push({
            symbol,
            operation,
            message,
            stack: [...stack],
            line
        });
    }

    function reject(message, line) {
        record("ERROR", "REJECT", message, line);

        return {
            valid: false,
            error: message,
            line,
            steps,
            stack
        };
    }

    while (position < xml.length) {

        // Normal text between tags
        if (xml[position] !== "<") {

            let end = xml.indexOf("<", position);

            if (end === -1) end = xml.length;

            const content = xml.slice(position, end);

            if (stack.length === 0 && content.trim() !== "") {
                return reject(
                    "Text is not allowed outside the root element.",
                    getLineNumber(xml, position)
                );
            }

            position = end;
            continue;
        }

        const line = getLineNumber(xml, position);

        // XML comment
        if (xml.startsWith("<!--", position)) {

            const end = xml.indexOf("-->", position + 4);

            if (end === -1) {
                return reject("Unclosed XML comment.", line);
            }

            const comment = xml.slice(position + 4, end);

            if (comment.includes("--")) {
                return reject("Invalid '--' inside XML comment.", line);
            }

            position = end + 3;
            continue;
        }

        // CDATA section
        if (xml.startsWith("<![CDATA[", position)) {

            if (stack.length === 0) {
                return reject("CDATA must be inside the root element.", line);
            }

            const end = xml.indexOf("]]>", position + 9);

            if (end === -1) {
                return reject("Unclosed CDATA section.", line);
            }

            position = end + 3;
            continue;
        }

        // XML processing instruction
        if (xml.startsWith("<?", position)) {

            const end = xml.indexOf("?>", position + 2);

            if (end === -1) {
                return reject("Unclosed processing instruction.", line);
            }

            position = end + 2;
            continue;
        }

        // DOCTYPE declaration
        if (/^<!DOCTYPE(?:\s|\[)/.test(xml.slice(position))) {

            if (doctypeSeen || rootCount > 0) {
                return reject("DOCTYPE must appear once before the root element.", line);
            }

            const end = findDeclarationEnd(xml, position + 9);

            if (end === -1) {
                return reject("Unclosed DOCTYPE declaration.", line);
            }

            doctypeSeen = true;
            position = end + 1;
            continue;
        }

        // Unsupported XML declaration
        if (xml.startsWith("<!", position)) {
            return reject("Unsupported or invalid XML declaration.", line);
        }

        // Find end of opening or closing tag
        const end = findTagEnd(xml, position + 1);

        if (end === -1) {
            return reject("Unclosed XML tag.", line);
        }

        let content = xml.slice(position + 1, end);

        // Closing tag
        if (content.startsWith("/")) {

            content = content.slice(1);

            const match = content.match(
                new RegExp("^(" + NAME + ")\\s*$")
            );

            if (!match) {
                return reject("Invalid closing tag.", line);
            }

            const closingTag = match[1];

            if (stack.length === 0) {
                return reject(
                    "Closing tag </" + closingTag + "> has no matching opening tag.",
                    line
                );
            }

            const top = stack[stack.length - 1];

            if (top !== closingTag) {
                return reject(
                    "Mismatched tag: expected </" + top +
                    "> but found </" + closingTag + ">.",
                    line
                );
            }

            // PDA POP operation
            stack.pop();

            record(
                "</" + closingTag + ">",
                "POP",
                "Matching closing tag found. Popped " + closingTag + " from stack.",
                line
            );

            if (stack.length === 0) {
                rootClosed = true;
            }

        } else {

            // Opening or self-closing tag
            let selfClosing = /\/\s*$/.test(content);

            if (selfClosing) {
                content = content.replace(/\/\s*$/, "");
            }

            const match = content.match(
                new RegExp("^(" + NAME + ")([\\s\\S]*)$")
            );

            if (!match) {
                return reject("Invalid opening tag.", line);
            }

            const tagName = match[1];
            const attributes = match[2];

            if (!validAttributes(attributes)) {
                return reject(
                    "Invalid attributes in <" + tagName + ">.",
                    line
                );
            }

            // Only one root element is permitted
            if (stack.length === 0) {

                if (rootClosed || rootCount > 0) {
                    return reject(
                        "Multiple root elements are not allowed.",
                        line
                    );
                }

                rootCount++;
            }

            if (selfClosing) {

                record(
                    "<" + tagName + "/>",
                    "SELF-CLOSING",
                    "Self-closing tag. No stack operation required.",
                    line
                );

                if (stack.length === 0) {
                    rootClosed = true;
                }

            } else {

                // PDA PUSH operation
                stack.push(tagName);

                record(
                    "<" + tagName + ">",
                    "PUSH",
                    "Opening tag found. Pushed " + tagName + " onto stack.",
                    line
                );
            }
        }

        position = end + 1;
    }

    // Final PDA acceptance conditions
    if (rootCount === 0) {
        return reject("XML document does not contain a root element.", 1);
    }

    if (stack.length !== 0) {

        const unclosed = stack[stack.length - 1];

        return reject(
            "Missing closing tag for <" + unclosed + ">.",
            xml.split("\n").length
        );
    }

    record(
        "END",
        "ACCEPT",
        "Input processed successfully. Stack is empty.",
        xml.split("\n").length
    );

    return {
        valid: true,
        error: null,
        steps,
        stack
    };
}

// Display the stack
function displayStack(stack) {

    stackDisplay.innerHTML = "";

    if (stack.length === 0) {
        stackDisplay.innerHTML =
            '<div class="empty-stack">Stack is empty</div>';
        return;
    }

    // Display top of stack first
    [...stack].reverse().forEach((item, index) => {

        const element = document.createElement("div");

        element.className = "stack-item";
        element.textContent = item;

        if (index === 0) {
            element.style.background = "#16a34a";
        }

        stackDisplay.appendChild(element);
    });
}

// Display one execution step
function showStep(index) {

    if (index < 0 || index >= executionSteps.length) return;

    const step = executionSteps[index];

    displayStack(step.stack);

    currentOperation.textContent = step.operation;
    currentSymbol.textContent = step.symbol;

    stepDetails.innerHTML = `
        <strong>Step:</strong> ${index + 1}<br>
        <strong>Line:</strong> ${step.line}<br>
        <strong>Operation:</strong> ${step.operation}<br>
        <strong>Explanation:</strong>
        ${step.message}<br>
        <strong>Stack:</strong>
        ${step.stack.length ? step.stack.join(" → ") : "Empty"}
    `;

    stepCounter.textContent =
        `Step: ${index + 1} / ${executionSteps.length}`;

    nextBtn.disabled = index === executionSteps.length - 1;
}

// Show final validation result
function showResult(output) {

    if (output.valid) {

        resultBox.className = "result-box valid";

        resultBox.textContent =
            "✓ VALID XML: All tags are correctly matched and nested. PDA ACCEPTS the input.";

    } else {

        resultBox.className = "result-box invalid";

        resultBox.textContent =
            "✗ INVALID XML: " + output.error +
            " (Line " + output.line + "). PDA REJECTS the input.";
    }
}

// Start validation
function runValidation(stepMode) {

    const xml = xmlInput.value.trim();

    if (!xml) {

        resultBox.className = "result-box invalid";
        resultBox.textContent = "Please enter XML code first.";

        return;
    }

    const output = validateXML(xml);

    executionSteps = output.steps;
    currentStep = 0;

    showResult(output);

    nextBtn.disabled = true;

    if (stepMode) {

        if (executionSteps.length > 0) {
            showStep(0);
            nextBtn.disabled = executionSteps.length === 1;
        }

    } else {

        if (executionSteps.length > 0) {
            showStep(executionSteps.length - 1);
        }
    }
}

// Button events
document.getElementById("validateBtn").addEventListener("click", () => {
    runValidation(false);
});

document.getElementById("stepBtn").addEventListener("click", () => {
    runValidation(true);
});

nextBtn.addEventListener("click", () => {

    if (currentStep < executionSteps.length - 1) {

        currentStep++;

        showStep(currentStep);
    }
});

document.getElementById("clearBtn").addEventListener("click", () => {

    xmlInput.value = "";

    executionSteps = [];
    currentStep = 0;

    resultBox.className = "result-box";
    resultBox.textContent = "Enter XML code and click Validate XML.";

    displayStack([]);

    currentOperation.textContent = "Waiting for input...";
    currentSymbol.textContent = "-";

    stepDetails.textContent = "PDA execution steps will appear here.";

    stepCounter.textContent = "Step: 0 / 0";

    nextBtn.disabled = true;

    document.getElementById("sampleSelect").value = "";
});

// Sample XML test cases
document.getElementById("sampleSelect").addEventListener("change", function () {

    const samples = {

        valid: `<college>
    <student>
        <name>Manasa</name>
        <department>CSE</department>
    </student>
</college>`,

        mismatch: `<student>
    <name>Manasa</student>
</name>`,

        missing: `<college>
    <student>
        <name>Manasa</name>
    </student>`,

        selfclosing: `<college>
    <student/>
    <teacher/>
</college>`,

        multiple: `<student></student>
<teacher></teacher>`
    };

    if (samples[this.value]) {
        xmlInput.value = samples[this.value];
    }
});

// Initial stack display
displayStack([]);