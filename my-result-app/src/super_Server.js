
import { useState, useEffect, useCallback } from "react";

const API_URL = "";

// ============================================
// 1. PARSE AIKEN QUESTION TEXT
// ============================================


function parseQuestionText(text) {

    if (!text || !text.trim()) {
        throw new Error("Question text is empty.");
    }

    const lines = text.replace(/\r/g, "").split("\n");

    const questionStartRegex =
        /^\s*(?:(?:question|q)\s*)?\d+\s*[.):-]\s*(.*)$/i;

    const optionRegex =
        /^\s*(?:\(([A-Z])\)|\[([A-Z])\]|([A-Z]))\s*[.):-]?\s+(.+?)\s*$/i;

    const answerRegex =
        /^\s*(?:CORRECT\s+ANSWER|ANSWER|ANS|KEY)\s*[:=-]\s*(?:OPTION\s*)?([A-Z])\s*$/i;

    const imageRegex =
        /^\s*(?:IMAGE|IMAGE URL)\s*[:=-]\s*(.+)$/i;

    // =====================================
    // 1. SPLIT QUESTIONS INTO BLOCKS
    // =====================================

    const blocks = [];

    let currentBlock = [];

    const numberedFormat = lines.some(line =>
        questionStartRegex.test(line)
    );

    for (const line of lines) {

        const trimmed = line.trim();

        if (!trimmed) {

            if (
                !numberedFormat &&
                currentBlock.some(value => answerRegex.test(value))
            ) {

                if (currentBlock.length > 0) {
                    blocks.push(currentBlock);
                    currentBlock = [];
                }
            }

            continue;
        }

        if (numberedFormat && questionStartRegex.test(line)) {

            if (currentBlock.length > 0) {
                blocks.push(currentBlock);
            }

            currentBlock = [line];

        } else {

            currentBlock.push(line);

        }

        // Unnumbered AIKEN: finish after ANSWER.
        if (
            !numberedFormat &&
            answerRegex.test(trimmed)
        ) {

            blocks.push(currentBlock);
            currentBlock = [];

        }
    }

    if (currentBlock.length > 0) {
        blocks.push(currentBlock);
    }

    if (blocks.length === 0) {
        throw new Error("No questions found.");
    }


    // =====================================
    // 2. PARSE EACH QUESTION
    // =====================================

    const questions = [];

    for (let i = 0; i < blocks.length; i++) {

        const block = blocks[i];

        let question = "";

        let options = [];

        let answer = "";

        let imageUrl = "";

        let optionsStarted = false;

        // Check if first line has question number.
        let startIndex = 0;

        const firstLine = block[0].trim();

        const questionMatch = firstLine.match(questionStartRegex);

        if (questionMatch) {

            question = questionMatch[1].trim();

            startIndex = 1;

        }


        for (let j = startIndex; j < block.length; j++) {

            const line = block[j].trim();

            if (!line) continue;


            // =================================
            // IMAGE
            // =================================

            const imageMatch = line.match(imageRegex);

            if (imageMatch) {

                imageUrl = imageMatch[1].trim();

                continue;
            }


            // =================================
            // ANSWER
            // =================================

            const answerMatch = line.match(answerRegex);

            if (answerMatch) {

                if (answer) {
                    throw new Error(
                        "Multiple answer declarations in question " +
                        (i + 1) + "."
                    );
                }

                answer = answerMatch[1].toUpperCase();

                continue;
            }


            // =================================
            // OPTIONS
            // =================================

            const optionMatch = line.match(optionRegex);

            if (optionMatch) {

                optionsStarted = true;

                const letter = (
                    optionMatch[1] ||
                    optionMatch[2] ||
                    optionMatch[3]
                ).toUpperCase();

                const optionText = optionMatch[4].trim();

                // Duplicate letter validation.
                const duplicate = options.some(option =>
                    option.letter === letter
                );

                if (duplicate) {

                    throw new Error(
                        "Duplicate option letter '" +
                        letter +
                        "' in question " +
                        (i + 1) +
                        ". Check your question file."
                    );

                }

                options.push({
                    letter: letter,
                    text: optionText
                });

                continue;
            }


            // =================================
            // QUESTION / OPTION CONTINUATION
            // =================================

            if (optionsStarted && options.length > 0) {

                // Continue previous option text.
                options[options.length - 1].text +=
                    " " + line;

            } else {

                // Continue question text.
                question +=
                    (question ? " " : "") + line;

            }

        }


        // =====================================
        // 3. VALIDATE QUESTION
        // =====================================

        if (!question.trim()) {

            throw new Error(
                "Question " + (i + 1) +
                " is missing question text."
            );

        }


        if (options.length < 2) {

            throw new Error(
                "Question " + (i + 1) +
                " must contain at least two options."
            );

        }


        if (!answer) {

            throw new Error(
                "Question " + (i + 1) +
                " is missing its correct answer."
            );

        }


        if (!options.some(option =>
            option.letter === answer
        )) {

            throw new Error(
                "Correct answer '" + answer +
                "' does not exist in question " +
                (i + 1) + "."
            );

        }


        // =====================================
        // 4. VALIDATE EMPTY OPTIONS
        // =====================================

        for (const option of options) {

            if (!option.text.trim()) {

                throw new Error(
                    "Option " + option.letter +
                    " is empty in question " +
                    (i + 1) + "."
                );

            }

        }


        // =====================================
        // 5. CREATE QUESTION OBJECT
        // =====================================

        const questionData = {
            question: question.trim(),
            options: options,
            answer: answer
        };

        if (imageUrl) {

            questionData.imageUrl = imageUrl;

        }

        questions.push(questionData);

    }


    // =====================================
    // 6. RETURN QUESTIONS
    // =====================================

    return questions;

}


// ============================================
// 1B. PARSE CODING QUESTION TEXT FORMAT
// ============================================

export function parseCodingQuestionText(text) {
    if (!text || !text.trim()) {
        throw new Error("Coding question format text is empty.");
    }

    const lines = text.replace(/\r/g, "").split("\n");
    const validLanguages = ["python", "c", "cpp", "java"];

    const parsed = {
        title: "",
        difficulty: "Easy",
        marks: 10,
        timeLimit: 30,
        allowedLanguages: ["python", "c", "cpp", "java"],
        description: "",
        sampleInput: "",
        sampleOutput: "",
        testCases: []
    };

    let activeField = "";
    let currentTestCase = null;

    function appendLine(target, value) {
        return target ? target + "\n" + value : value;
    }

    function flushTestCase() {
        if (currentTestCase) {
            parsed.testCases.push({
                input: currentTestCase.input.trimEnd(),
                expectedOutput: currentTestCase.expectedOutput.trimEnd(),
                isHidden: currentTestCase.isHidden
            });
            currentTestCase = null;
        }
    }

    for (const rawLine of lines) {
        const headerMatch = rawLine.match(
            /^\s*(TITLE|DIFFICULTY|MARKS|TIME|TIME_LIMIT|LANGUAGES|ALLOWED_LANGUAGES|DESCRIPTION|SAMPLE_INPUT|SAMPLE_OUTPUT|TESTCASE|INPUT|OUTPUT|EXPECTED_OUTPUT|HIDDEN)\s*:\s*(.*)$/i
        );

        if (headerMatch) {
            const key = headerMatch[1].toUpperCase();
            const val = headerMatch[2];

            if (key === "TITLE") {
                flushTestCase();
                parsed.title = val.trim();
                activeField = "title";
            } else if (key === "DIFFICULTY") {
                flushTestCase();
                const norm = val.trim().toLowerCase();
                if (norm === "medium") parsed.difficulty = "Medium";
                else if (norm === "hard") parsed.difficulty = "Hard";
                else parsed.difficulty = "Easy";
                activeField = "";
            } else if (key === "MARKS") {
                flushTestCase();
                parsed.marks = Math.max(1, Number(val.trim()) || 10);
                activeField = "";
            } else if (key === "TIME" || key === "TIME_LIMIT") {
                flushTestCase();
                parsed.timeLimit = Math.max(1, Number(val.trim()) || 30);
                activeField = "";
            } else if (key === "LANGUAGES" || key === "ALLOWED_LANGUAGES") {
                flushTestCase();
                const langs = val
                    .split(/[,\s]+/)
                    .map(s => s.trim().toLowerCase())
                    .filter(s => validLanguages.includes(s));
                if (langs.length > 0) {
                    parsed.allowedLanguages = [...new Set(langs)];
                }
                activeField = "";
            } else if (key === "DESCRIPTION") {
                flushTestCase();
                if (val.trim()) parsed.description = appendLine(parsed.description, val);
                activeField = "description";
            } else if (key === "SAMPLE_INPUT") {
                flushTestCase();
                if (val !== "") parsed.sampleInput = appendLine(parsed.sampleInput, val);
                activeField = "sampleInput";
            } else if (key === "SAMPLE_OUTPUT") {
                flushTestCase();
                if (val !== "") parsed.sampleOutput = appendLine(parsed.sampleOutput, val);
                activeField = "sampleOutput";
            } else if (key === "TESTCASE") {
                flushTestCase();
                currentTestCase = { input: "", expectedOutput: "", isHidden: false };
                activeField = "testcase";
            } else if (key === "INPUT") {
                if (!currentTestCase) {
                    currentTestCase = { input: "", expectedOutput: "", isHidden: false };
                }
                if (val !== "") currentTestCase.input = appendLine(currentTestCase.input, val);
                activeField = "tcInput";
            } else if (key === "OUTPUT" || key === "EXPECTED_OUTPUT") {
                if (!currentTestCase) {
                    currentTestCase = { input: "", expectedOutput: "", isHidden: false };
                }
                if (val !== "") {
                    currentTestCase.expectedOutput = appendLine(currentTestCase.expectedOutput, val);
                }
                activeField = "tcOutput";
            } else if (key === "HIDDEN") {
                if (!currentTestCase) {
                    currentTestCase = { input: "", expectedOutput: "", isHidden: true };
                }
                currentTestCase.isHidden = val.trim().toLowerCase() === "true";
                activeField = "";
            }
            continue;
        }

        if (activeField === "description") {
            parsed.description = appendLine(parsed.description, rawLine);
        } else if (activeField === "sampleInput") {
            parsed.sampleInput = appendLine(parsed.sampleInput, rawLine);
        } else if (activeField === "sampleOutput") {
            parsed.sampleOutput = appendLine(parsed.sampleOutput, rawLine);
        } else if (activeField === "tcInput" && currentTestCase) {
            currentTestCase.input = appendLine(currentTestCase.input, rawLine);
        } else if (activeField === "tcOutput" && currentTestCase) {
            currentTestCase.expectedOutput = appendLine(currentTestCase.expectedOutput, rawLine);
        }
    }

    flushTestCase();

    parsed.description = parsed.description.trim();
    parsed.sampleInput = parsed.sampleInput.trim();
    parsed.sampleOutput = parsed.sampleOutput.trim();

    if (!parsed.title) {
        throw new Error("Missing TITLE: in coding question format.");
    }
    if (!parsed.description) {
        throw new Error("Missing DESCRIPTION: in coding question format.");
    }
    if (parsed.testCases.length === 0) {
        if (parsed.sampleOutput) {
            parsed.testCases.push({
                input: parsed.sampleInput,
                expectedOutput: parsed.sampleOutput,
                isHidden: false
            });
        } else {
            throw new Error("Add at least one TESTCASE: block (with INPUT: and OUTPUT:).");
        }
    }

    return parsed;
}


// ============================================
// 2. ADMIN DASHBOARD HOOK
// ============================================

export function useAdminDashboard() {

    // ========================================
    // STATES
    // ========================================

    const [loggedIn, setLoggedIn] = useState(false);

    const [loginPassword, setLoginPassword] = useState("");

   

    const [questionFile, setQuestionFile] = useState(null);

    const [typedQuestions, setTypedQuestions] = useState("");

    const [studentCSVFile, setStudentCSVFile] = useState(null);

    const [students, setStudents] = useState([]);

    const [results, setResults] = useState([]);

    const [overallResults, setOverallResults] = useState([]);

    const [overallSummary, setOverallSummary] = useState({
        totalStudents: 0,
        appearedCount: 0,
        notAttemptedCount: 0,
        bothSectionsCount: 0,
        avgOverallPercentage: 0,
        maxMcqTotal: 0,
        maxCodingTotal: 0,
        activeCodingCount: 0
    });

    const [mcqQuestions, setMcqQuestions] = useState([]);

    const [codingQuestions, setCodingQuestions] = useState([]);

    const [questionCount, setQuestionCount] = useState(0);

    const [reviewEnabled, setReviewEnabled] = useState(false);

    const [imagePasteMessage, setImagePasteMessage] = useState("");

    const [messages, setMessages] = useState({});
    const [quizTitle, setQuizTitle] = useState("Online Quiz");
    const [loading, setLoading] = useState({
        login: false,
        txt: false,
        typed: false,
        csv: false,
        students: false,
        results: false,
        overallResults: false,
        codingQuestions: false,
        review: false,
        addStudent: false,
        deleteQuestions: false,
        deleteResults: false,
        sendAllEmails: false,
        sendingResultId: null,
    });

    const [confirmOpen, setConfirmOpen] = useState(false);

    const [confirmMessage, setConfirmMessage] = useState("");

    const [confirmAction, setConfirmAction] = useState(null);


    // ========================================
    // 3. MESSAGE FUNCTION
    // ========================================

    const showMessage = useCallback(function showMessage(name, text, isError = false) {

        setMessages(previous => ({
            ...previous,
            [name]: {
                text,
                isError
            }
        }));

    }, []);


    // ========================================
    // 4. LOADING FUNCTION
    // ========================================

    const setLoadingValue = useCallback(function setLoadingValue(name, value) {

        setLoading(previous => ({
            ...previous,
            [name]: value
        }));

    }, []);


    // ========================================
    // 5. API REQUEST FUNCTION
    // ========================================

    const apiRequest = useCallback(async function apiRequest(url, options = {}) {

        const password = sessionStorage.getItem("adminPassword");

        const headers = {
            ...(options.headers || {})
        };

        if (password) {
            headers["x-admin-password"] = password;
        }

        const response = await fetch(API_URL + url, {
            ...options,
            headers
        });

        let data;

        try {
            data = await response.json();
        } catch {
            data = {};
        }

        if (!response.ok) {

            throw new Error(
                data.message ||
                data.error ||
                "Request failed. Please try again."
            );

        }

        return data;
    }, []);


    // ========================================
    // 6. ADMIN LOGIN
    // ========================================


async function handleAdminLogin(event) {

    event.preventDefault();

    if (!loginPassword.trim()) {
        showMessage("admin", "Enter admin password.", true);
        return;
    }

    setLoadingValue("login", true);

    try {

        const response = await fetch("/api/admin/login", {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                password: loginPassword
            })
        });

        const data = await response.json();

        if (!response.ok || data.success !== true) {
            throw new Error(
                data.message || "Login failed."
            );
        }

        sessionStorage.setItem(
            "adminPassword",
            loginPassword
        );

        setLoggedIn(true);

        showMessage(
            "dashboard",
            data.message || "Admin login successful."
        );

    } catch (error) {

        sessionStorage.removeItem("adminPassword");

        setLoggedIn(false);

        showMessage(
            "admin",
            error.message,
            true
        );

    } finally {

        setLoadingValue("login", false);

    }
}


    // ========================================
    // 7. VERIFY EXISTING LOGIN
    // ========================================

    useEffect(() => {

        async function verifyLogin() {

            const savedPassword =
                sessionStorage.getItem("adminPassword");

            if (!savedPassword) return;

            try {

                // Verify the saved password against a protected route.
                await apiRequest("/api/admin/review-setting");

                setLoggedIn(true);

            } catch {

                sessionStorage.removeItem("adminPassword");

                setLoggedIn(false);

            }
        }

        verifyLogin();

    }, [apiRequest]);


    // ========================================
    // 8. ADMIN LOGOUT
    // ========================================

    function handleLogout() {

        sessionStorage.removeItem("adminPassword");

        setLoggedIn(false);

        setLoginPassword("");

        setStudents([]);

        setResults([]);

        setOverallResults([]);

        setOverallSummary({
            totalStudents: 0,
            appearedCount: 0,
            notAttemptedCount: 0,
            bothSectionsCount: 0,
            avgOverallPercentage: 0,
            maxMcqTotal: 0,
            maxCodingTotal: 0,
            activeCodingCount: 0
        });

        setMcqQuestions([]);

        setCodingQuestions([]);

        setQuestionCount(0);

        setReviewEnabled(false);

        setMessages({});

    }


    // ========================================
    // 10. REFRESH STUDENTS
    // ========================================

    const refreshStudents = useCallback(async function refreshStudents() {

        setLoadingValue("students", true);

        try {

            const data = await apiRequest(
                "/api/admin/students"
            );

            setStudents(
                Array.isArray(data)
                    ? data
                    : data.students || []
            );

        } catch (error) {

            showMessage(
                "students",
                error.message,
                true
            );

        } finally {

            setLoadingValue("students", false);

        }
    }, [apiRequest, setLoadingValue, showMessage]);


    // ========================================
    // 11. REFRESH RESULTS & OVERALL RESULTS
    // ========================================

    const refreshResults = useCallback(async function refreshResults() {

        setLoadingValue("results", true);

        try {

            const data = await apiRequest(
                "/api/admin/results"
            );

            setResults(
                Array.isArray(data)
                    ? data
                    : data.results || []
            );

        } catch (error) {

            showMessage(
                "results",
                error.message,
                true
            );

        } finally {

            setLoadingValue("results", false);

        }
    }, [apiRequest, setLoadingValue, showMessage]);

    const refreshOverallResults = useCallback(async function refreshOverallResults() {

        setLoadingValue("overallResults", true);

        try {

            const data = await apiRequest(
                "/api/admin/overall-results"
            );

            setOverallResults(
                Array.isArray(data.results) ? data.results : []
            );

            if (data.summary) {
                setOverallSummary(data.summary);
            }

        } catch (error) {

            showMessage(
                "results",
                error.message,
                true
            );

        } finally {

            setLoadingValue("overallResults", false);

        }
    }, [apiRequest, setLoadingValue, showMessage]);

    const refreshCodingQuestions = useCallback(async function refreshCodingQuestions() {

        setLoadingValue("codingQuestions", true);

        try {

            const data = await apiRequest(
                "/api/admin/coding/questions"
            );

            setCodingQuestions(
                Array.isArray(data.questions) ? data.questions : []
            );

        } catch (error) {

            showMessage(
                "coding",
                error.message,
                true
            );

        } finally {

            setLoadingValue("codingQuestions", false);

        }
    }, [apiRequest, setLoadingValue, showMessage]);

    const refreshQuestionCount = useCallback(async function refreshQuestionCount() {

        try {

            const data = await apiRequest(
                "/api/admin/questions"
            );

            const questions = Array.isArray(data.questions)
                ? data.questions
                : [];

            setMcqQuestions(questions);

            setQuestionCount(
                data.total !== undefined
                    ? data.total
                    : questions.length
            );

        } catch (error) {

            showMessage(
                "questions",
                error.message,
                true
            );

        }
    }, [apiRequest, showMessage]);

    const refreshReviewSetting = useCallback(async function refreshReviewSetting() {

        try {

            const data = await apiRequest(
                "/api/admin/review-setting"
            );

            setReviewEnabled(
                data.reviewEnabled === true
            );

        } catch (error) {

            showMessage(
                "review",
                error.message,
                true
            );

        }
    }, [apiRequest, showMessage]);

    const fetchQuizTitle = useCallback(async function fetchQuizTitle() {

        try {

            const data = await apiRequest(
                "/api/admin/test-title"
            );

            setQuizTitle(
                data.testTitle || "Online Quiz"
            );

        } catch (error) {

            showMessage(
                "title",
                error.message,
                true
            );

        }

    }, [apiRequest, showMessage]);

    const loadDashboardData = useCallback(async function loadDashboardData() {

        await Promise.all([
            refreshStudents(),
            refreshResults(),
            refreshOverallResults(),
            refreshQuestionCount(),
            refreshCodingQuestions(),
            refreshReviewSetting(),
            fetchQuizTitle()
        ]);

    }, [
        refreshStudents,
        refreshResults,
        refreshOverallResults,
        refreshQuestionCount,
        refreshCodingQuestions,
        refreshReviewSetting,
        fetchQuizTitle
    ]);

    useEffect(() => {

        if (!loggedIn) return undefined;

        let active = true;
        Promise.resolve().then(() => {
            if (active) {
                loadDashboardData();
            }
        });

        return () => {
            active = false;
        };

    }, [loggedIn, loadDashboardData]);

    // ========================================
// SEND EMAIL TO ONE STUDENT
// ========================================

async function handleSendResultEmail(result) {

    const resultId = result._id || result.mcqResultId;

    if (!resultId) {
        showMessage("results", "No MCQ result available to email for this student.", true);
        return;
    }

    openConfirm(
        "Send quiz result email to " +
        (result.rollNumber || result.studentName) + "?",

        async function () {

            setLoading(previous => ({
                ...previous,
                sendingResultId: resultId
            }));

            try {

                const data = await apiRequest(
                    "/api/admin/results/" + resultId + "/send-email",
                    {
                        method: "POST"
                    }
                );

                showMessage(
                    "results",
                    data.message || "Email sent successfully."
                );

                await Promise.all([refreshResults(), refreshOverallResults()]);

            } catch (error) {

                showMessage(
                    "results",
                    error.message,
                    true
                );

                await Promise.all([refreshResults(), refreshOverallResults()]);

            } finally {

                setLoading(previous => ({
                    ...previous,
                    sendingResultId: null
                }));

            }
        }
    );
}

// ========================================
// SEND EMAIL TO ALL STUDENTS
// ========================================

function handleSendAllResultEmails() {

    openConfirm(
        "Are you sure you want to send result emails to all eligible students?",

        async function () {

            setLoadingValue("sendAllEmails", true);

            try {

                const data = await apiRequest(
                    "/api/admin/results/send-all-emails",
                    {
                        method: "POST"
                    }
                );

                showMessage(
                    "results",
                    "Email process completed. Sent: " +
                    data.sent +
                    ", Failed: " +
                    data.failed +
                    ", Skipped: " +
                    data.skipped
                );

                await Promise.all([refreshResults(), refreshOverallResults()]);

            } catch (error) {

                showMessage(
                    "results",
                    error.message,
                    true
                );

            } finally {

                setLoadingValue("sendAllEmails", false);

            }
        }
    );
}


// ========================================
// 14. QUIZ TITLE SETTINGS
// ========================================

// Save quiz title to MongoDB

async function saveQuizTitle() {

    if (!quizTitle.trim()) {

        showMessage(
            "title",
            "Please enter a quiz title.",
            true
        );

        return;
    }

    try {

        const data = await apiRequest(
            "/api/admin/test-title",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    testTitle: quizTitle.trim()
                })
            }
        );

        setQuizTitle(
            data.testTitle || quizTitle.trim()
        );

        showMessage(
            "title",
            data.message || "Quiz title saved successfully."
        );

    } catch (error) {

        showMessage(
            "title",
            error.message,
            true
        );

    }

}

    // ========================================
    // 15. IMPORT QUESTIONS FROM TXT
    // ========================================

    async function handleTXTImport() {

        if (!questionFile) {

            showMessage(
                "txt",
                "Please select a TXT file.",
                true
            );

            return;
        }

        setLoadingValue("txt", true);

        try {

            const text = await questionFile.text();

            const questions = parseQuestionText(text);

            const data = await apiRequest(
                "/api/admin/questions",
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    body: JSON.stringify({
                        questions
                    })
                }
            );

            showMessage(
                "txt",
                data.message ||
                questions.length + " questions imported successfully."
            );

            setQuestionFile(null);

            await Promise.all([refreshQuestionCount(), refreshOverallResults()]);

        } catch (error) {

            showMessage(
                "txt",
                error.message,
                true
            );

        } finally {

            setLoadingValue("txt", false);

        }
    }


    // ========================================
    // 16. MANUAL QUESTION IMPORT
    // ========================================

    async function handleTypedImport() {

        if (!typedQuestions.trim()) {

            showMessage(
                "typed",
                "Enter questions first.",
                true
            );

            return;
        }

        setLoadingValue("typed", true);

        try {

            const questions = parseQuestionText(
                typedQuestions
            );

            const data = await apiRequest(
                "/api/admin/questions",
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    body: JSON.stringify({
                        questions
                    })
                }
            );

            showMessage(
                "typed",
                data.message ||
                questions.length + " questions imported successfully."
            );

            setTypedQuestions("");

            await Promise.all([refreshQuestionCount(), refreshOverallResults()]);

        } catch (error) {

            showMessage(
                "typed",
                error.message,
                true
            );

        } finally {

            setLoadingValue("typed", false);

        }
    }


    // ========================================
    // 17. PASTE IMAGE INTO QUESTION
    // ========================================

    async function handleQuestionPaste(event) {

        const items = event.clipboardData?.items;

        if (!items) return;

        for (const item of items) {

            if (item.type.indexOf("image") === 0) {

                event.preventDefault();

                const imageFile = item.getAsFile();

                if (!imageFile) return;

                setImagePasteMessage(
                    "Uploading image..."
                );

                try {

                    const formData = new FormData();

                    formData.append(
                        "image",
                        imageFile
                    );

                    const data = await apiRequest(
                        "/api/admin/upload-image",
                        {
                            method: "POST",
                            body: formData
                        }
                    );

                    const imageUrl =
                        data.imageUrl ||
                        data.url ||
                        data.secure_url;

                    if (!imageUrl) {

                        throw new Error(
                            "Image URL was not returned."
                        );

                    }

                    setTypedQuestions(previous => {

                        return previous +
                            "\nIMAGE: " +
                            imageUrl +
                            "\n";

                    });

                    setImagePasteMessage(
                        "Image uploaded successfully."
                    );

                } catch (error) {

                    setImagePasteMessage(
                        "Image upload failed: " +
                        error.message
                    );

                }

                break;
            }
        }
    }


    // ========================================
    // 18. DELETE MCQ QUESTION(S)
    // ========================================

    function handleDeleteMcqQuestion(question) {

        openConfirm(
            "Delete this MCQ question?\n\n" +
            (question.question || "").slice(0, 120),

            async function () {

                try {

                    const data = await apiRequest(
                        "/api/admin/questions/" + question._id,
                        {
                            method: "DELETE"
                        }
                    );

                    showMessage(
                        "questions",
                        data.message ||
                        "MCQ question deleted."
                    );

                    await Promise.all([refreshQuestionCount(), refreshOverallResults()]);

                } catch (error) {

                    showMessage(
                        "questions",
                        error.message,
                        true
                    );

                }
            }
        );
    }

    function handleDeleteAllQuestions() {

        openConfirm(
            "Are you sure you want to delete all questions?",

            async function () {

                setLoadingValue(
                    "deleteQuestions",
                    true
                );

                try {

                    const data = await apiRequest(
                        "/api/admin/questions",
                        {
                            method: "DELETE"
                        }
                    );

                    showMessage(
                        "questions",
                        data.message ||
                        "All questions deleted."
                    );

                    await Promise.all([refreshQuestionCount(), refreshOverallResults()]);

                } catch (error) {

                    showMessage(
                        "questions",
                        error.message,
                        true
                    );

                } finally {

                    setLoadingValue(
                        "deleteQuestions",
                        false
                    );

                }
            }
        );
    }


    // ========================================
    // 19. ADD STUDENT
    // ========================================

   
async function handleAddStudent(event) {
    event.preventDefault();

    const form = event.currentTarget;

    const rollNumber = form.elements.rollNumber.value.trim();
    const email = form.elements.email.value.trim().toLowerCase();
    const password = form.elements.studentPassword.value;

    if (!rollNumber || !email || !password) {
        showMessage(
            "addStudent",
            "Enter roll number, email and password.",
            true
        );
        return;
    }

    setLoadingValue("addStudent", true);

    try {
        const data = await apiRequest(
            "/api/admin/students",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    rollNumber,
                    email,
                    password
                })
            }
        );

        showMessage(
            "addStudent",
            data.message || "Student added successfully."
        );

        form.reset();

        await refreshStudents();

    } catch (error) {
        showMessage(
            "addStudent",
            error.message,
            true
        );
    } finally {
        setLoadingValue("addStudent", false);
    }
}


    // ========================================
    // 20. DOWNLOAD STUDENT CSV TEMPLATE
    // ========================================

    
function downloadStudentCSVTemplate() {
    const csv =
        "Roll Number,Email,Password\n" +
        "23CB001,student1@gmail.com,student123\n" +
        "23CB002,student2@gmail.com,student123\n";

    const blob = new Blob(
        [csv],
        { type: "text/csv" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "students-template.csv";

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(url);
}


    // ========================================
    // 21. IMPORT STUDENTS CSV
    // ========================================

  
async function handleCSVImport() {
    if (!studentCSVFile) {
        showMessage("csv", "Please select a CSV file.", true);
        return;
    }

    setLoadingValue("csv", true);

    try {
        const csvText = await studentCSVFile.text();

        const lines = csvText.trim().split(/\r?\n/);

        if (lines.length < 2) {
            throw new Error("CSV file contains no student records.");
        }

        const headers = lines[0]
            .split(",")
            .map(value => value.trim().toLowerCase());

        const rollIndex = headers.findIndex(value =>
            value === "roll number" || value === "rollnumber"
        );

        const emailIndex = headers.findIndex(value =>
            value === "email" || value === "email address"
        );

        const passwordIndex = headers.findIndex(value =>
            value === "password"
        );

        if (
            rollIndex === -1 ||
            emailIndex === -1 ||
            passwordIndex === -1
        ) {
            throw new Error(
                "CSV must contain Roll Number, Email and Password columns."
            );
        }

        const studentsToImport = [];

        for (let i = 1; i < lines.length; i++) {
            if (!lines[i].trim()) continue;

            const values = lines[i].split(",");

            const rollNumber = values[rollIndex]?.trim();
            const email = values[emailIndex]?.trim().toLowerCase();
            const password = values[passwordIndex]?.trim();

            if (rollNumber && email && password) {
                studentsToImport.push({
                    rollNumber,
                    email,
                    password
                });
            }
        }

        if (studentsToImport.length === 0) {
            throw new Error("No valid student records found.");
        }

        const data = await apiRequest(
            "/api/admin/import-students",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    students: studentsToImport
                })
            }
        );

        showMessage(
            "csv",
            data.message || studentsToImport.length + " students imported."
        );

        setStudentCSVFile(null);

        await refreshStudents();

    } catch (error) {
        showMessage("csv", error.message, true);
    } finally {
        setLoadingValue("csv", false);
    }
}



    // ========================================
    // 22. DELETE SINGLE STUDENT
    // ========================================

    function handleDeleteStudent(student) {

        openConfirm(
            "Delete student " + student.rollNumber + "?",

            async function () {

                try {

                    const data = await apiRequest(
                        "/api/admin/students/" + student._id,
                        {
                            method: "DELETE"
                        }
                    );

                    showMessage(
                        "students",
                        data.message ||
                        "Student deleted successfully."
                    );

                    await refreshStudents();

                } catch (error) {

                    showMessage(
                        "students",
                        error.message,
                        true
                    );

                }
            }
        );
    }


    // ========================================
    // 23. ENABLE / DISABLE REVIEW
    // ========================================

    async function handleToggleReview() {

        setLoadingValue("review", true);

        try {

            const newStatus = !reviewEnabled;

            const data = await apiRequest(
                "/api/admin/review-setting",
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    body: JSON.stringify({
                        reviewEnabled: newStatus
                    })
                }
            );

            setReviewEnabled(
                data.reviewEnabled !== undefined
                    ? data.reviewEnabled
                    : newStatus
            );

            showMessage(
                "review",
                "Review setting updated successfully."
            );

        } catch (error) {

            showMessage(
                "review",
                error.message,
                true
            );

        } finally {

            setLoadingValue("review", false);

        }
    }


    // ========================================
    // 24. DELETE ALL RESULTS
    // ========================================

    function handleDeleteAllResults() {

        openConfirm(
            "Are you sure you want to permanently delete ALL student overall results (MCQ and Coding)?",

            async function () {

                setLoadingValue(
                    "deleteResults",
                    true
                );

                try {

                    await Promise.all([
                        apiRequest("/api/admin/results", { method: "DELETE" }),
                        apiRequest("/api/admin/coding/results/delete-all", { method: "DELETE" })
                    ]);

                    showMessage(
                        "results",
                        "All student results (MCQ and Coding) deleted successfully."
                    );

                    await Promise.all([refreshResults(), refreshOverallResults()]);

                } catch (error) {

                    showMessage(
                        "results",
                        error.message,
                        true
                    );

                } finally {

                    setLoadingValue(
                        "deleteResults",
                        false
                    );

                }
            }
        );
    }


    // ========================================
    // 25. CONFIRMATION MODAL
    // ========================================

    const openConfirm = useCallback(function openConfirm(message, action) {

        setConfirmMessage(message);

        setConfirmAction(() => action);

        setConfirmOpen(true);

    }, []);


    function confirmYes() {

        setConfirmOpen(false);

        if (confirmAction) {
            confirmAction();
        }

        setConfirmAction(null);

    }


    function confirmNo() {

        setConfirmOpen(false);

        setConfirmAction(null);

    }


    // ========================================
    // 26. RETURN ALL STATES AND FUNCTIONS
    // ========================================

    return {

        loggedIn,

        loginPassword,
        setLoginPassword,

        quizTitle,
        setQuizTitle,

        questionFile,
        setQuestionFile,

        typedQuestions,
        setTypedQuestions,

        studentCSVFile,
        setStudentCSVFile,

        students,
        results,
        overallResults,
        overallSummary,
        mcqQuestions,
        codingQuestions,
        questionCount,

        reviewEnabled,

        imagePasteMessage,

        messages,
        loading,

        confirmOpen,
        confirmMessage,

        apiRequest,
        showMessage,
        openConfirm,

        handleAdminLogin,
        handleLogout,

        saveQuizTitle,

        handleTXTImport,
        handleTypedImport,
        handleQuestionPaste,

        refreshQuestionCount,
        refreshCodingQuestions,
        handleDeleteMcqQuestion,
        handleDeleteAllQuestions,

        handleAddStudent,
        downloadStudentCSVTemplate,
        handleCSVImport,

        refreshStudents,
        handleDeleteStudent,

        handleToggleReview,
        refreshResults,
        refreshOverallResults,
        handleDeleteAllResults,


        handleSendResultEmail,
        handleSendAllResultEmails,
        
        confirmYes,
        confirmNo

    };

}
