
/* =====================================================
   TESTZEN - STUDENT CODING EXAM
   COMPLETE coding.js

   Run Code:
   Checks visible test cases.

   Final Submit:
   Checks visible + hidden test cases.

   Hidden test inputs and expected outputs are never shown.
===================================================== */

(function () {

    "use strict";


    /* =========================================
       1. CONFIGURATION
    ========================================= */

    const CODING_API = "/api/coding";
    const TOKEN_KEY = "quizStudentToken";

    let codingQuestions = [];
    let selectedCodingQuestion = null;
    let selectedQuestionIndex = 0;

    let studentCodingEditor = null;

    let codingTimerInterval = null;
    let codingTimeRemaining = 0;
    let codingExamSubmitted = false;
    let codingLoading = false;
    let codingLoadPromise = null;
    let codingRunning = false;
    let codingSubmitting = false;

    let editorReady = false;
    let activeEditorLanguage = "python";

    const submittedCodingQuestions = new Set();
    const codeDrafts = {};
    const customInputByQuestion = {};
    const remainingTimeByQuestion = {};
    const submissionResultByQuestion = {};


    /* =========================================
       2. STARTER CODE
    ========================================= */

    const starterCode = {

        python: `# Write your Python program here
`,

        java: `import java.util.Scanner;

public class Main {

    public static void main(String[] args) {

        Scanner sc = new Scanner(System.in);

        // Write your code here

        sc.close();
    }
}`,

        c: `#include <stdio.h>

int main() {

    // Write your code here

    return 0;
}`,

        cpp: `#include <iostream>
using namespace std;

int main() {

    // Write your code here

    return 0;
}`

    };


    /* =========================================
       3. COMMON FUNCTIONS
    ========================================= */

    function getElement(id) {
        return document.getElementById(id);
    }


    function getStudentToken() {
        return localStorage.getItem(TOKEN_KEY) || "";
    }


    function getStudentHeaders() {

        return {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + getStudentToken()
        };

    }


    function showMessage(elementId, message, type) {

        const element = getElement(elementId);

        if (!element) return;

        element.textContent = message;
        element.style.display = "block";
        element.style.visibility = "visible";
        element.style.whiteSpace = "pre-wrap";
        element.style.overflowWrap = "anywhere";

        element.classList.remove(
            "submission-status-error",
            "submission-status-success",
            "submission-status-info"
        );

        if (type === "error") {

            element.style.color = "#b91c1c";
            element.classList.add("submission-status-error");

        } else if (type === "success") {

            element.style.color = "#15803d";
            element.classList.add("submission-status-success");

        } else {

            element.style.color = "#1d4ed8";
            element.classList.add("submission-status-info");

        }

    }


    function clearMessage(elementId) {

        const element = getElement(elementId);

        if (!element) return;

        element.textContent = "";
        element.style.display = "none";
        element.classList.remove(
            "submission-status-error",
            "submission-status-success",
            "submission-status-info"
        );

    }


    /* =========================================
       4. EXECUTION OUTPUT
    ========================================= */

    function setOutput(message, type) {

        const output = getElement("studentCodingOutput");

        if (!output) return;

        output.textContent = message;

        output.style.display = "block";
        output.style.visibility = "visible";
        output.style.opacity = "1";

        output.style.whiteSpace = "pre-wrap";
        output.style.overflowWrap = "anywhere";

        output.style.minHeight = "80px";

        if (type === "error") {

            output.style.color = "#fca5a5";

        } else if (type === "success") {

            output.style.color = "#86efac";

        } else {

            output.style.color = "#e2e8f0";

        }

    }


    function clearTestCaseResults() {

        const container =
            getElement("codingTestCaseResults");

        if (!container) return;

        container.innerHTML = "";
        container.style.display = "block";

    }


    function getTestResults(data) {

        if (Array.isArray(data.testResults)) {
            return data.testResults;
        }

        if (Array.isArray(data.results)) {
            return data.results;
        }

        return [];

    }


    async function readCodingResponse(response) {

        const responseText = await response.text();

        try {

            return JSON.parse(responseText);

        } catch (error) {

            throw new Error(
                "Invalid server response. Please check the coding API."
            );

        }

    }


    /* =========================================
       5. DISPLAY TEST CASE RESULTS
    ========================================= */

    function renderTestCaseResults(results, showFailureDetails) {

        const container =
            getElement("codingTestCaseResults");

        if (!container) return;

        container.innerHTML = "";
        container.style.display = "block";
        container.style.visibility = "visible";

        if (!Array.isArray(results) || results.length === 0) {

            container.textContent =
                "No test-case details returned by the server.";

            return;

        }

        results.forEach(function (test, index) {

            const row = document.createElement("div");

            row.className = "coding-test-case-item";

            const hidden = test.hidden === true;
            const passed = test.passed === true;

            const heading =
                document.createElement("div");

            heading.className =
                "coding-test-case-heading";

            const name =
                document.createElement("strong");

            name.textContent =
                (hidden
                    ? "Hidden Test Case "
                    : "Visible Test Case ") +
                (test.caseNumber || index + 1);

            const status =
                document.createElement("span");

            status.textContent =
                passed ? "PASSED" : "FAILED";

            status.className =
                passed
                    ? "coding-test-passed"
                    : "coding-test-failed";

            heading.appendChild(name);
            heading.appendChild(status);

            row.appendChild(heading);


            // Hidden test details must never be exposed.
            if (!hidden && showFailureDetails && !passed) {

                const details =
                    document.createElement("pre");

                details.textContent =
                    "Expected: " +
                    (test.expectedOutput ??
                        test.expected ??
                        "Not provided") +

                    "\nYour Output: " +

                    (test.actualOutput ??
                        test.output ??
                        "No output") +

                    (test.error
                        ? "\nError: " + test.error
                        : "") +

                    (test.compileOutput
                        ? "\nCompile Message: " +
                          test.compileOutput
                        : "");

                row.appendChild(details);

            }

            container.appendChild(row);

        });

    }


    /* =========================================
       6. EDITOR FUNCTIONS
    ========================================= */

    function getSelectedLanguage() {

        const element =
            getElement("studentCodingLanguage");

        return element
            ? element.value.toLowerCase()
            : "python";

    }


    function getEditorCode() {

        if (studentCodingEditor && editorReady) {

            return studentCodingEditor.getValue();

        }

        return "";

    }


    function setEditorCode(code) {

        if (studentCodingEditor && editorReady) {

            studentCodingEditor.setValue(code || "");

        }

    }


    function getStarterCode(language) {

        return starterCode[language] || "";

    }


    function setEditorLanguage(language) {

        if (
            !studentCodingEditor ||
            !editorReady ||
            !window.monaco
        ) {
            return;
        }

        const model =
            studentCodingEditor.getModel();

        if (!model) return;

        window.monaco.editor.setModelLanguage(
            model,
            language
        );

    }


    function resetCodingEditorForNewAttempt() {

        const language = getSelectedLanguage();

        if (studentCodingEditor && editorReady) {

            setEditorLanguage(language);

            setEditorCode(
                getStarterCode(language)
            );

        }

        setOutput(
            "Select Run Code to execute your program.",
            "info"
        );

        clearMessage("codingSubmissionResult");

        clearTestCaseResults();

        const inputElement =
            getElement("studentCodingInput");

        if (inputElement) {
            inputElement.value = "";
        }

    }


    /* =========================================
       7. BUTTON VISIBILITY
    ========================================= */

    function ensureCodingButtonsVisible() {

        const runButton =
            getElement("studentRunCode");

        const submitButton =
            getElement("studentSubmitCode");

        [runButton, submitButton].forEach(function (button) {

            if (!button) return;

            button.style.display = "inline-flex";
            button.style.visibility = "visible";
            button.style.opacity = "1";

        });

    }


    function setCodingButtonState(id, disabled, text) {

        const button = getElement(id);

        if (!button) return;

        button.disabled = disabled;
        button.textContent = text;

        button.style.display = "inline-flex";
        button.style.visibility = "visible";

    }


    function updateQuestionButtonState() {

        ensureCodingButtonsVisible();

        if (!selectedCodingQuestion) return;

        const questionId =
            String(selectedCodingQuestion._id);

        const alreadySubmitted =
            submittedCodingQuestions.has(questionId);

        const runButton =
            getElement("studentRunCode");

        const submitButton =
            getElement("studentSubmitCode");

        const disabled =
            alreadySubmitted ||
            codingTimeRemaining <= 0 ||
            codingRunning ||
            codingSubmitting;

        const prevButton =
            getElement("codingPreviousQuestion");

        const nextButton =
            getElement("codingNextQuestion");

        if (prevButton) {
            prevButton.disabled = selectedQuestionIndex <= 0;
        }

        if (nextButton) {
            nextButton.disabled =
                selectedQuestionIndex >= codingQuestions.length - 1;
        }

        if (runButton) {

            runButton.disabled = disabled;

            runButton.textContent =
                codingRunning ? "Running..." : "Run Code";

        }

        if (submitButton) {

            submitButton.disabled = disabled;

            submitButton.textContent =
                codingSubmitting
                    ? "Submitting..."
                    : alreadySubmitted
                        ? "Submitted"
                        : "Final Submit";

        }

    }


    function getDraftForQuestion(questionId) {
        if (!codeDrafts[questionId]) {
            codeDrafts[questionId] = {
                language: "",
                codeByLang: {}
            };
        }

        return codeDrafts[questionId];
    }

    function saveCurrentQuestionState() {
        if (!selectedCodingQuestion) return;

        const questionId = String(selectedCodingQuestion._id);
        const draft = getDraftForQuestion(questionId);
        const currentLang = activeEditorLanguage || getSelectedLanguage();

        draft.language = currentLang;

        if (editorReady && studentCodingEditor) {
            draft.codeByLang[currentLang] = getEditorCode();
        }

        const inputElement = getElement("studentCodingInput");
        if (inputElement) {
            customInputByQuestion[questionId] = inputElement.value;
        }

        if (!submittedCodingQuestions.has(questionId) && codingTimeRemaining > 0) {
            remainingTimeByQuestion[questionId] = codingTimeRemaining;
        }
    }


    /* =========================================
       8. MONACO EDITOR INITIALIZATION
    ========================================= */

    function initializeCodingEditor() {

        const editorElement =
            getElement("studentCodeEditor");

        if (!editorElement) return;

        if (editorReady) return;

        if (!window.require || !window.require.config) {

            setOutput(
                "Monaco editor could not load. Please refresh the page.",
                "error"
            );

            return;

        }

        if (window.__testzenMonacoLoading) return;

        window.__testzenMonacoLoading = true;

        window.require.config({

            paths: {

                vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.52.2/min/vs"

            }

        });

        window.require(
            ["vs/editor/editor.main"],

            function () {

                if (editorReady) return;

                studentCodingEditor =
                    window.monaco.editor.create(
                        editorElement,
                        {

                            value: getStarterCode(
                                getSelectedLanguage()
                            ),

                            language: getSelectedLanguage(),

                            theme: "vs-dark",

                            automaticLayout: true,

                            fontSize: 14,

                            minimap: {
                                enabled: false
                            },

                            scrollBeyondLastLine: false,

                            wordWrap: "on",

                            tabSize: 4,

                            lineNumbers: "on",

                            padding: {
                                top: 12,
                                bottom: 12
                            }

                        }
                    );

                editorReady = true;
                window.studentCodingEditor = studentCodingEditor;

                console.log(
                    "Testzen Monaco Editor initialized."
                );

                if (selectedCodingQuestion) {
                    const qId = String(selectedCodingQuestion._id);
                    const lang = getSelectedLanguage();
                    activeEditorLanguage = lang;
                    const draft = getDraftForQuestion(qId);
                    const initialCode =
                        draft.codeByLang[lang] !== undefined
                            ? draft.codeByLang[lang]
                            : getStarterCode(lang);

                    setEditorLanguage(lang);
                    setEditorCode(initialCode);
                }

                window.dispatchEvent(
                    new Event("testzen-editor-ready")
                );

            },

            function (error) {

                console.error(
                    "Monaco loading error:",
                    error
                );

                setOutput(
                    "Unable to load code editor. Please refresh the page.",
                    "error"
                );

            }

        );

    }


    /* =========================================
       9. LOAD CODING QUESTIONS
    ========================================= */

    async function loadCodingQuestions() {

        if (codingLoading && codingLoadPromise) {
            return codingLoadPromise;
        }

        codingLoading = true;

        codingLoadPromise = (async function () {

            const listElement =
                getElement("codingQuestionList");

            if (listElement) {

                listElement.textContent =
                    "Loading questions...";

            }

            try {

                const response = await fetch(
                    CODING_API + "/questions",
                    {
                        method: "GET",
                        cache: "no-store"
                    }
                );

                const data =
                    await readCodingResponse(response);

                if (!response.ok || data.success !== true) {

                    throw new Error(
                        data.message ||
                        "Unable to load coding questions."
                    );

                }

                codingQuestions =
                    Array.isArray(data.questions)
                        ? data.questions
                        : [];

                const countElement =
                    getElement("codingQuestionCount");

                if (countElement) {

                    countElement.textContent =
                        "Attempted: " +
                        submittedCodingQuestions.size +
                        " / " +
                        codingQuestions.length;

                }

                if (codingQuestions.length === 0) {

                    selectedCodingQuestion = null;
                    stopCodingTimer();

                    if (listElement) {

                        listElement.textContent =
                            "No programming questions available.";

                    }

                    showProblemDetailsEmpty();

                    clearTestCaseResults();

                    setOutput(
                        "No coding questions available.",
                        "info"
                    );

                    setCodingButtonState(
                        "studentRunCode",
                        true,
                        "Run Code"
                    );

                    setCodingButtonState(
                        "studentSubmitCode",
                        true,
                        "Final Submit"
                    );

                    return 0;

                }

                if (
                    selectedQuestionIndex < 0 ||
                    selectedQuestionIndex >= codingQuestions.length
                ) {

                    selectedQuestionIndex = 0;

                }

                renderCodingQuestionList();

                selectCodingQuestion(
                    selectedQuestionIndex
                );

                return codingQuestions.length;

            } catch (error) {

                console.error(
                    "Coding question loading error:",
                    error
                );

                if (listElement) {
                    listElement.textContent = error.message;
                }

                setOutput(
                    error.message,
                    "error"
                );

                return codingQuestions.length;

            } finally {

                codingLoading = false;
                codingLoadPromise = null;

            }

        })();

        return codingLoadPromise;

    }


    /* =========================================
       10. RENDER QUESTION NAVIGATION
    ========================================= */

    function renderCodingQuestionList() {

        const listElement =
            getElement("codingQuestionList");

        if (!listElement) return;

        listElement.innerHTML = "";

        codingQuestions.forEach(function (question, index) {

            const button =
                document.createElement("button");

            button.type = "button";

            button.className =
                "coding-question-item";

            if (index === selectedQuestionIndex) {

                button.classList.add("active");

            }

            if (
                submittedCodingQuestions.has(
                    String(question._id)
                )
            ) {

                button.classList.add("submitted");

            }

            button.textContent = index + 1;

            button.title =
                question.title ||
                "Question " + (index + 1);

            button.addEventListener(
                "click",
                function () {

                    selectCodingQuestion(index);

                }
            );

            listElement.appendChild(button);

        });

        const countElement =
            getElement("codingQuestionCount");

        if (countElement) {

            countElement.textContent =
                "Attempted: " +
                submittedCodingQuestions.size +
                " / " +
                codingQuestions.length;

        }

    }


    /* =========================================
       11. SELECT QUESTION
    ========================================= */

    function isCodingExamVisible() {
        const section = getElement("codingExamSection");
        return Boolean(section && section.style.display !== "none");
    }

    function selectCodingQuestion(index) {

        if (
            !Number.isInteger(index) ||
            index < 0 ||
            index >= codingQuestions.length
        ) {
            return;
        }

        if (selectedCodingQuestion) {
            saveCurrentQuestionState();
        }

        selectedQuestionIndex = index;

        selectedCodingQuestion =
            codingQuestions[index];

        stopCodingTimer();

        renderCodingQuestionList();

        displayCodingQuestion(
            selectedCodingQuestion
        );

        const questionId =
            String(selectedCodingQuestion._id);

        const alreadySubmitted =
            submittedCodingQuestions.has(questionId);

        const savedSubmission =
            submissionResultByQuestion[questionId];

        if (alreadySubmitted && savedSubmission) {
            showMessage(
                "codingSubmissionResult",
                savedSubmission.resultText,
                savedSubmission.resultColor
            );
            setOutput(
                savedSubmission.resultText,
                savedSubmission.resultColor
            );
            renderTestCaseResults(
                savedSubmission.testResults || [],
                false
            );
        } else {
            clearMessage(
                "codingSubmissionResult"
            );

            clearTestCaseResults();

            setOutput(
                "Select Run Code to execute visible test cases.",
                "info"
            );
        }

        const languageElement =
            getElement("studentCodingLanguage");

        const draft = getDraftForQuestion(questionId);

        if (languageElement) {

            const allowed =
                Array.isArray(
                    selectedCodingQuestion.allowedLanguages
                )
                    ? selectedCodingQuestion.allowedLanguages
                    : ["python", "c", "cpp", "java"];

            Array.from(
                languageElement.options
            ).forEach(function (option) {

                option.disabled =
                    !allowed.includes(option.value);

            });

            if (draft.language && allowed.includes(draft.language)) {
                languageElement.value = draft.language;
            } else if (!allowed.includes(languageElement.value)) {
                languageElement.value =
                    allowed[0] || "python";
            }

        }

        const inputElement = getElement("studentCodingInput");
        if (inputElement) {
            inputElement.value =
                customInputByQuestion[questionId] !== undefined
                    ? customInputByQuestion[questionId]
                    : "";
        }

        initializeCodingEditor();

        const language =
            getSelectedLanguage();

        activeEditorLanguage = language;

        if (editorReady) {

            setEditorLanguage(language);

            const savedCode =
                draft.codeByLang[language] !== undefined
                    ? draft.codeByLang[language]
                    : getStarterCode(language);

            setEditorCode(savedCode);

        }

        const defaultSeconds =
            Math.max(1, (Number(selectedCodingQuestion.timeLimit) || 30) * 60);

        if (!alreadySubmitted) {
            const savedSeconds = remainingTimeByQuestion[questionId];
            codingTimeRemaining =
                typeof savedSeconds === "number" && savedSeconds >= 0
                    ? savedSeconds
                    : defaultSeconds;

            updateCodingTimerDisplay();

            if (isCodingExamVisible() && codingTimeRemaining > 0) {
                startCodingTimerSeconds(codingTimeRemaining);
            }

        } else {

            const timerElement =
                getElement("codingTimer");

            if (timerElement) {

                timerElement.textContent =
                    "Submitted";
                timerElement.style.color = "";

            }

        }

        updateQuestionButtonState();

    }


    /* =========================================
       12. DISPLAY QUESTION DETAILS
    ========================================= */

    function displayCodingQuestion(question) {

        const title =
            getElement("codingProblemTitle");

        const marks =
            getElement("codingProblemMarks");

        const description =
            getElement("codingProblemDescription");

        const sampleInput =
            getElement("codingSampleInput");

        const sampleOutput =
            getElement("codingSampleOutput");

        if (title) {

            title.textContent =
                question.title || "Coding Question";

        }

        if (marks) {

            marks.textContent =
                (question.marks || 0) + " Marks";

        }

        if (description) {

            description.textContent =
                question.description || "";

        }

        if (sampleInput) {

            sampleInput.textContent =
                question.sampleInput || "No sample input";

        }

        if (sampleOutput) {

            sampleOutput.textContent =
                question.sampleOutput || "No sample output";

        }

    }


    function showProblemDetailsEmpty() {

        const title =
            getElement("codingProblemTitle");

        const marks =
            getElement("codingProblemMarks");

        const description =
            getElement("codingProblemDescription");

        const sampleInput =
            getElement("codingSampleInput");

        const sampleOutput =
            getElement("codingSampleOutput");

        if (title) {
            title.textContent = "No coding question";
        }

        if (marks) {
            marks.textContent = "";
        }

        if (description) {

            description.textContent =
                "No active programming questions are available.";

        }

        if (sampleInput) {
            sampleInput.textContent = "";
        }

        if (sampleOutput) {
            sampleOutput.textContent = "";
        }

    }


    /* =========================================
       13. LANGUAGE CHANGE
    ========================================= */

    function handleLanguageChange() {

        if (!selectedCodingQuestion) return;

        const questionId =
            String(selectedCodingQuestion._id);

        if (
            submittedCodingQuestions.has(questionId)
        ) {
            return;
        }

        const draft = getDraftForQuestion(questionId);

        if (editorReady && studentCodingEditor && activeEditorLanguage) {
            draft.codeByLang[activeEditorLanguage] = getEditorCode();
        }

        const language =
            getSelectedLanguage();

        activeEditorLanguage = language;
        draft.language = language;

        setEditorLanguage(language);

        const nextCode =
            draft.codeByLang[language] !== undefined
                ? draft.codeByLang[language]
                : getStarterCode(language);

        setEditorCode(nextCode);

        clearTestCaseResults();

        setOutput(
            "Language changed to " + language.toUpperCase() + ".",
            "info"
        );

    }


    /* =========================================
       14. CODING TIMER
    ========================================= */

    function startCodingTimer(minutes) {
        startCodingTimerSeconds(Math.max(1, minutes * 60));
    }

    function startCodingTimerSeconds(totalSeconds) {

        stopCodingTimer();

        codingTimeRemaining =
            Math.max(0, Number(totalSeconds) || 0);

        updateCodingTimerDisplay();

        updateQuestionButtonState();

        if (codingTimeRemaining <= 0) {
            return;
        }

        codingTimerInterval =
            setInterval(function () {

                codingTimeRemaining--;

                if (selectedCodingQuestion) {
                    remainingTimeByQuestion[String(selectedCodingQuestion._id)] =
                        codingTimeRemaining;
                }

                updateCodingTimerDisplay();

                if (codingTimeRemaining <= 0) {

                    stopCodingTimer();

                    codingTimeRemaining = 0;

                    if (selectedCodingQuestion) {
                        remainingTimeByQuestion[String(selectedCodingQuestion._id)] = 0;
                    }

                    updateQuestionButtonState();

                    showMessage(
                        "codingSubmissionResult",
                        "Time is over for this question.",
                        "error"
                    );

                }

            }, 1000);

    }


    function updateCodingTimerDisplay() {

        const timerElement =
            getElement("codingTimer");

        if (!timerElement) return;

        const minutes =
            Math.floor(codingTimeRemaining / 60);

        const seconds =
            codingTimeRemaining % 60;

        timerElement.textContent =
            String(minutes).padStart(2, "0") +
            ":" +
            String(seconds).padStart(2, "0");

        if (codingTimeRemaining <= 60) {

            timerElement.style.color =
                "#dc2626";

        } else {

            timerElement.style.color = "";

        }

    }


    function stopCodingTimer() {

        if (codingTimerInterval) {

            clearInterval(codingTimerInterval);

            codingTimerInterval = null;

        }

    }


    /* =========================================
       15. PREVIOUS / NEXT QUESTION
    ========================================= */

    function attachQuestionNavigationEvents() {

        const previousButton =
            getElement("codingPreviousQuestion");

        const nextButton =
            getElement("codingNextQuestion");

        if (previousButton) {

            previousButton.addEventListener(
                "click",
                function () {

                    if (selectedQuestionIndex > 0) {

                        selectCodingQuestion(
                            selectedQuestionIndex - 1
                        );

                    }

                }
            );

        }

        if (nextButton) {

            nextButton.addEventListener(
                "click",
                function () {

                    if (
                        selectedQuestionIndex <
                        codingQuestions.length - 1
                    ) {

                        selectCodingQuestion(
                            selectedQuestionIndex + 1
                        );

                    }

                }
            );

        }

    }


    /* =========================================
       16. CHECK LOGIN
    ========================================= */

    function checkCodingStudentLogin() {

        if (!getStudentToken()) {

            showMessage(
                "codingSubmissionResult",
                "Please log in as a student before running or submitting code.",
                "error"
            );

            return false;

        }

        return true;

    }


    /* =========================================
       17. CHECK QUESTION STATE
    ========================================= */

    function canUseSelectedQuestion() {

        if (!selectedCodingQuestion) {

            setOutput(
                "Please select a coding question.",
                "error"
            );

            return false;

        }

        const questionId =
            String(selectedCodingQuestion._id);

        if (
            submittedCodingQuestions.has(questionId)
        ) {

            showMessage(
                "codingSubmissionResult",
                "This question has already been submitted.",
                "error"
            );

            updateQuestionButtonState();

            return false;

        }

        if (codingTimeRemaining <= 0) {

            showMessage(
                "codingSubmissionResult",
                "Time is over for this question.",
                "error"
            );

            updateQuestionButtonState();

            return false;

        }

        return true;

    }


    /* =========================================
       18. RUN CODE
       VISIBLE TEST CASES ONLY
    ========================================= */

    async function runStudentCode() {

        if (codingRunning || codingSubmitting) return;

        if (!canUseSelectedQuestion()) return;

        if (!checkCodingStudentLogin()) return;

        const language =
            getSelectedLanguage();

        const code =
            getEditorCode();

        const inputElement =
            getElement("studentCodingInput");

        const input =
            inputElement
                ? inputElement.value
                : "";

        if (!code.trim()) {

            setOutput(
                "Please write your code first.",
                "error"
            );

            return;

        }

        const allowed =
            selectedCodingQuestion.allowedLanguages || [];

        if (!allowed.includes(language)) {

            setOutput(
                "This programming language is not allowed.",
                "error"
            );

            return;

        }

        codingRunning = true;

        clearTestCaseResults();

        clearMessage(
            "codingSubmissionResult"
        );

        setCodingButtonState(
            "studentRunCode",
            true,
            "Running..."
        );

        setCodingButtonState(
            "studentSubmitCode",
            true,
            "Final Submit"
        );

        setOutput(
            "Executing your code. Please wait...",
            "info"
        );

        try {

            const response = await fetch(
                CODING_API + "/run",
                {
                    method: "POST",
                    headers: getStudentHeaders(),

                    body: JSON.stringify({

                        questionId:
                            selectedCodingQuestion._id,

                        language: language,

                        code: code,

                        input: input

                    })

                }
            );

            const data =
                await readCodingResponse(response);

            if (response.status === 401) {

                throw new Error(
                    "Your student session has expired. Please log in again."
                );

            }

            if (!response.ok || data.success !== true) {

                throw new Error(
                    data.message ||
                    "Code execution failed."
                );

            }

            const results =
                getTestResults(data);

            if (
                results.length > 0 ||
                data.mode === "testcases"
            ) {

                const visibleResults =
                    results.filter(function (test) {

                        return test.hidden !== true;

                    });

                renderTestCaseResults(
                    visibleResults,
                    true
                );

                const passed =
                    Number(
                        data.passedCases ??
                        visibleResults.filter(function (test) {

                            return test.passed === true;

                        }).length
                    );

                const total =
                    Number(
                        data.totalCases ??
                        visibleResults.length
                    );

                const failed =
                    Number(
                        data.failedCases ??
                        Math.max(0, total - passed)
                    );

                const outputText =
                    "VISIBLE TEST CASE RESULTS\n\n" +
                    "Passed: " + passed + " / " + total + "\n" +
                    "Failed: " + failed + " / " + total;

                setOutput(
                    outputText,
                    failed === 0 && total > 0
                        ? "success"
                        : "error"
                );

            } else {

                let outputText = "";

                if (data.compileOutput) {

                    outputText +=
                        "COMPILE MESSAGE\n" +
                        data.compileOutput +
                        "\n\n";

                }

                if (data.error) {

                    outputText +=
                        "ERROR\n" +
                        data.error +
                        "\n\n";

                }

                outputText +=
                    "PROGRAM OUTPUT\n" +
                    (data.output ?? "No output produced.");

                setOutput(
                    outputText,
                    data.completed === false || data.error
                        ? "error"
                        : "success"
                );

            }

        } catch (error) {

            console.error(
                "Run code error:",
                error
            );

            setOutput(
                error.message ||
                "Code execution failed.",
                "error"
            );

        } finally {

            codingRunning = false;

            updateQuestionButtonState();

        }

    }


    /* =========================================
       19. FINAL SUBMIT
       VISIBLE + HIDDEN TEST CASES
    ========================================= */

    async function executeCodingSubmission(language, code) {

        codingSubmitting = true;
        window.codingSubmissionInProgress = true;
        clearTestCaseResults();

        setCodingButtonState(
            "studentSubmitCode",
            true,
            "Submitting..."
        );

        setCodingButtonState(
            "studentRunCode",
            true,
            "Running..."
        );

        showMessage(
            "codingSubmissionResult",
            "Running all test cases. Please wait...",
            "info"
        );

        setOutput(
            "Your final submission is being evaluated...",
            "info"
        );

        try {

            const response = await fetch(
                CODING_API + "/submit",
                {
                    method: "POST",
                    headers: getStudentHeaders(),

                    body: JSON.stringify({

                        questionId:
                            selectedCodingQuestion._id,

                        language: language,

                        code: code

                    })

                }
            );

            const data =
                await readCodingResponse(response);

            if (response.status === 401) {

                throw new Error(
                    "Your student session has expired. Please log in again."
                );

            }

            if (!response.ok || data.success !== true) {

                throw new Error(
                    data.message ||
                    "Code submission failed."
                );

            }

            const questionId = String(selectedCodingQuestion._id);
            submittedCodingQuestions.add(questionId);
            codingExamSubmitted = true;
            window.codingExamSubmitted = true;
            if (submittedCodingQuestions.size >= codingQuestions.length) {
                window.codingExamCompleted = true;
            }
            window.codingSubmissionInProgress = false;
            stopCodingTimer();

            const results =
                getTestResults(data);

            // Hidden case input and expected output are never displayed.
            renderTestCaseResults(
                results,
                false
            );

            const score =
                data.score ?? 0;

            const totalMarks =
                data.totalMarks ??
                selectedCodingQuestion.marks ??
                0;

            const passed =
                data.passedCases ?? 0;

            const total =
                data.totalCases ?? results.length;

            const status =
                data.status || "Submitted";

            const resultText =
                "CODING SUBMISSION RESULT\n\n" +
                "Status: " + status + "\n" +
                "Score: " + score + " / " + totalMarks + "\n" +
                "Passed Test Cases: " + passed + " / " + total;

            const resultColor =
                status === "Accepted"
                    ? "success"
                    : "error";

            submissionResultByQuestion[questionId] = {
                resultText: resultText,
                resultColor: resultColor,
                testResults: results
            };

            showMessage(
                "codingSubmissionResult",
                resultText,
                resultColor
            );

            setOutput(
                resultText,
                resultColor
            );

            renderCodingQuestionList();

            updateQuestionButtonState();

        } catch (error) {

            console.error(
                "Coding submission error:",
                error
            );

            showMessage(
                "codingSubmissionResult",
                error.message ||
                "Unable to submit code.",
                "error"
            );

            setOutput(
                error.message ||
                "Unable to submit code.",
                "error"
            );

        } finally {

            codingSubmitting = false;
            window.codingSubmissionInProgress = false;
            updateQuestionButtonState();

        }

    }

    async function submitStudentCode() {

        if (codingSubmitting || codingRunning) return;

        if (!canUseSelectedQuestion()) return;

        if (!checkCodingStudentLogin()) return;

        const language =
            getSelectedLanguage();

        const code =
            getEditorCode();

        if (!code.trim()) {

            showMessage(
                "codingSubmissionResult",
                "Please write your code before submitting.",
                "error"
            );

            return;

        }

        const allowed =
            selectedCodingQuestion.allowedLanguages || [];

        if (!allowed.includes(language)) {

            showMessage(
                "codingSubmissionResult",
                "This programming language is not allowed.",
                "error"
            );

            return;

        }

        const confirmMessage =
            "Are you sure you want to submit this coding answer? All visible and hidden test cases will be checked.";

        if (typeof window.showConfirmation === "function") {
            window.showConfirmation(confirmMessage, function () {
                executeCodingSubmission(language, code);
            });
            return;
        }

        if (!window.confirm(confirmMessage)) return;

        await executeCodingSubmission(language, code);

    }


    /* =========================================
       20. OPEN CODING EXAM
    ========================================= */

    async function openCodingExam() {

        const section =
            getElement("codingExamSection");

        if (!section) {

            console.error(
                "codingExamSection element not found."
            );

            return;

        }

        const mcqCount =
            typeof window.getMcqQuestionsCount === "function"
                ? Number(window.getMcqQuestionsCount()) || 0
                : 0;

        if (codingQuestions.length === 0) {
            await loadCodingQuestions();
        }

        if (codingQuestions.length === 0) {
            return;
        }

        const mcqLayout = document.querySelector(".quiz-layout");
        const codingStartContainer =
            getElement("codingStartContainer") ||
            document.querySelector(".coding-start-container");
        const backToMcqBtn = getElement("backToMcqBtn");
        const sectionBadge = getElement("sectionBadge");
        const codingHeaderTitle = getElement("codingHeaderTitle");

        if (mcqLayout) {
            mcqLayout.style.display = "none";
        }

        if (codingStartContainer) {
            codingStartContainer.style.display = "none";
        }

        if (backToMcqBtn) {
            backToMcqBtn.style.display = mcqCount > 0 ? "inline-flex" : "none";
        }

        if (sectionBadge) {
            sectionBadge.textContent =
                mcqCount > 0 ? "Section 2: Coding" : "Coding Assessment";
            sectionBadge.style.display = "inline-block";
        }

        if (codingHeaderTitle) {
            codingHeaderTitle.textContent =
                mcqCount > 0 ? "Section 2: Coding Assessment" : "Coding Assessment";
        }

        section.style.display = "flex";

        ensureCodingButtonsVisible();

        initializeCodingEditor();

        if (!selectedCodingQuestion) {
            selectCodingQuestion(0);
        } else {
            const qId = String(selectedCodingQuestion._id);
            if (!submittedCodingQuestions.has(qId) && codingTimeRemaining > 0 && !codingTimerInterval) {
                startCodingTimerSeconds(codingTimeRemaining);
            }
            updateQuestionButtonState();
        }

        requestAnimationFrame(function () {
            if (editorReady && studentCodingEditor) {
                studentCodingEditor.layout();
            }
        });

    }


    /* =========================================
       21. CLOSE CODING EXAM
    ========================================= */

    function closeCodingExam(options) {

        const reset = Boolean(options && options.reset);

        if (!reset && selectedCodingQuestion) {
            saveCurrentQuestionState();
        }

        const section =
            getElement("codingExamSection");

        if (section) {

            section.style.display = "none";

        }

        stopCodingTimer();

        if (reset) {
            submittedCodingQuestions.clear();
            Object.keys(codeDrafts).forEach(function (k) { delete codeDrafts[k]; });
            Object.keys(customInputByQuestion).forEach(function (k) { delete customInputByQuestion[k]; });
            Object.keys(remainingTimeByQuestion).forEach(function (k) { delete remainingTimeByQuestion[k]; });
            Object.keys(submissionResultByQuestion).forEach(function (k) { delete submissionResultByQuestion[k]; });
            selectedQuestionIndex = 0;
            selectedCodingQuestion = null;
            codingExamSubmitted = false;
            window.codingExamSubmitted = false;
            window.codingExamCompleted = false;
            return;
        }

        const mcqCount =
            typeof window.getMcqQuestionsCount === "function"
                ? Number(window.getMcqQuestionsCount()) || 0
                : 0;

        if (mcqCount > 0 && codingQuestions.length > 0) {
            const mcqLayout = document.querySelector(".quiz-layout");
            const codingStartContainer =
                getElement("codingStartContainer") ||
                document.querySelector(".coding-start-container");
            const sectionBadge = getElement("sectionBadge");

            if (mcqLayout) {
                mcqLayout.style.display = "";
            }

            if (codingStartContainer) {
                codingStartContainer.style.display = "flex";
            }

            if (sectionBadge) {
                sectionBadge.textContent = "Section 1: MCQ";
                sectionBadge.style.display = "inline-block";
            }
        }

    }


    /* =========================================
       22. EVENT LISTENERS
    ========================================= */

    function attachCodingEvents() {

        const languageElement =
            getElement("studentCodingLanguage");

        if (languageElement) {

            languageElement.addEventListener(
                "change",
                handleLanguageChange
            );

        }

        const runButton =
            getElement("studentRunCode");

        if (runButton) {

            runButton.addEventListener(
                "click",
                runStudentCode
            );

        }

        const submitButton =
            getElement("studentSubmitCode");

        if (submitButton) {

            submitButton.addEventListener(
                "click",
                submitStudentCode
            );

        }

        attachQuestionNavigationEvents();

        ensureCodingButtonsVisible();

    }


    /* =========================================
       23. EXPOSE FUNCTIONS
    ========================================= */

    window.loadCodingQuestions =
        loadCodingQuestions;

    window.getCodingQuestionsCount = function () {
        return codingQuestions.length;
    };

    window.openCodingExam =
        openCodingExam;

    window.closeCodingExam =
        closeCodingExam;

    window.runStudentCode =
        runStudentCode;

    window.submitStudentCode =
        submitStudentCode;


    /* =========================================
       24. PAGE INITIALIZATION
    ========================================= */

    function initializeCodingPage() {

        attachCodingEvents();

        loadCodingQuestions();

    }


    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initializeCodingPage

        );

    } else {

        initializeCodingPage();

    }

})();
