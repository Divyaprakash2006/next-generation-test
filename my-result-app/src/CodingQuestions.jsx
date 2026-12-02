import { useCallback, useEffect, useState } from "react";
import { parseCodingQuestionText } from "./super_Server.js";

const API = "/api/admin/coding/questions";

const SAMPLE_FORMAT = `TITLE: Sum of Two Numbers
DIFFICULTY: Easy
MARKS: 10
TIME: 30
LANGUAGES: python, c, cpp, java
DESCRIPTION:
Read two space-separated integers A and B from standard input and print their sum.

SAMPLE_INPUT:
5 7

SAMPLE_OUTPUT:
12

TESTCASE:
INPUT: 5 7
OUTPUT: 12
HIDDEN: false

TESTCASE:
INPUT: -10 25
OUTPUT: 15
HIDDEN: true

TESTCASE:
INPUT: 1000 2500
OUTPUT: 3500
HIDDEN: true`;

const EMPTY_FORM = {
    title: "",
    description: "",
    allowedLanguages: ["python", "c", "cpp", "java"],
    difficulty: "Easy",
    marks: 10,
    timeLimit: 30,
    sampleInput: "",
    sampleOutput: "",
    testCases: [
        {
            input: "",
            expectedOutput: "",
            isHidden: false
        }
    ]
};

function CodingQuestions({ admin, view = "all", onAddCoding }) {
    const [localQuestions, setLocalQuestions] = useState([]);
    const [editingId, setEditingId] = useState(null);
    const [assignMode, setAssignMode] = useState("form");
    const [formatText, setFormatText] = useState("");
    const [message, setMessage] = useState({ text: "", isError: false });
    const [loading, setLoading] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);

    const questions = admin ? admin.codingQuestions : localQuestions;
    const showEditor = view === "import" || view === "all" || editingId !== null;
    const showList = view === "manage" || view === "all";

    const request = useCallback(
        async function request(url, options = {}) {
            if (admin?.apiRequest) {
                return admin.apiRequest(url, options);
            }

            const response = await fetch(url, {
                ...options,
                headers: {
                    ...(options.body instanceof FormData
                        ? {}
                        : { "Content-Type": "application/json" }),
                    "x-admin-password": sessionStorage.getItem("adminPassword") || "",
                    ...options.headers
                }
            });

            const data = await response.json();
            if (!response.ok || data.success === false) {
                throw new Error(data.message || "Request failed.");
            }
            return data;
        },
        [admin]
    );

    const reloadQuestions = useCallback(
        async function reloadQuestions() {
            if (admin?.refreshCodingQuestions) {
                await admin.refreshCodingQuestions();
                return;
            }
            const data = await request(API);
            setLocalQuestions(data.questions || []);
        },
        [admin, request]
    );

    useEffect(() => {
        if (!admin) {
            let active = true;
            request(API)
                .then(data => {
                    if (active) setLocalQuestions(data.questions || []);
                })
                .catch(err => {
                    if (active) setMessage({ text: err.message, isError: true });
                });
            return () => {
                active = false;
            };
        }
        return undefined;
    }, [admin, request]);

    function confirmAction(text, fn) {
        if (admin?.openConfirm) {
            admin.openConfirm(text, fn);
        } else if (window.confirm(text)) {
            fn();
        }
    }

    function handleChange(event) {
        const { name, value } = event.target;
        setForm(previous => ({
            ...previous,
            [name]: value
        }));
    }

    function handleLanguageChange(language) {
        setForm(previous => {
            const selected = previous.allowedLanguages;
            return {
                ...previous,
                allowedLanguages: selected.includes(language)
                    ? selected.filter(item => item !== language)
                    : [...selected, language]
            };
        });
    }

    function handleTestCaseChange(index, field, value) {
        setForm(previous => ({
            ...previous,
            testCases: previous.testCases.map((test, i) =>
                i === index ? { ...test, [field]: value } : test
            )
        }));
    }

    function addTestCase() {
        setForm(previous => ({
            ...previous,
            testCases: [
                ...previous.testCases,
                { input: "", expectedOutput: "", isHidden: true }
            ]
        }));
    }

    function removeTestCase(index) {
        setForm(previous => ({
            ...previous,
            testCases: previous.testCases.filter((_, i) => i !== index)
        }));
    }

    function resetForm() {
        setEditingId(null);
        setForm(EMPTY_FORM);
    }

    function startEdit(question) {
        setEditingId(question._id);
        setAssignMode("form");
        setMessage({ text: "", isError: false });
        setForm({
            title: question.title || "",
            description: question.description || "",
            allowedLanguages:
                Array.isArray(question.allowedLanguages) &&
                question.allowedLanguages.length > 0
                    ? question.allowedLanguages
                    : ["python", "c", "cpp", "java"],
            difficulty: question.difficulty || "Easy",
            marks: question.marks || 10,
            timeLimit: question.timeLimit || 30,
            sampleInput: question.sampleInput || "",
            sampleOutput: question.sampleOutput || "",
            testCases:
                Array.isArray(question.testCases) && question.testCases.length > 0
                    ? question.testCases.map(tc => ({
                          input: tc.input || "",
                          expectedOutput: tc.expectedOutput || "",
                          isHidden: tc.isHidden !== false
                      }))
                    : [{ input: "", expectedOutput: "", isHidden: false }]
        });
    }

    async function saveQuestion(event) {
        event.preventDefault();

        if (!form.title.trim() || !form.description.trim()) {
            setMessage({ text: "Enter question title and description.", isError: true });
            return;
        }

        if (form.allowedLanguages.length === 0) {
            setMessage({ text: "Select at least one programming language.", isError: true });
            return;
        }

        if (form.testCases.length === 0) {
            setMessage({ text: "Add at least one test case.", isError: true });
            return;
        }

        setLoading(true);
        setMessage({ text: "", isError: false });

        try {
            const payload = {
                ...form,
                marks: Number(form.marks),
                timeLimit: Number(form.timeLimit)
            };

            if (editingId) {
                const data = await request(`${API}/${editingId}`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload)
                });
                setMessage({
                    text: data.message || "Coding question updated successfully.",
                    isError: false
                });
            } else {
                const data = await request(API, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload)
                });
                setMessage({
                    text: data.message || "Coding question assigned successfully.",
                    isError: false
                });
            }

            resetForm();
            await reloadQuestions();
            if (admin?.refreshOverallResults) {
                await admin.refreshOverallResults();
            }
        } catch (error) {
            setMessage({ text: error.message, isError: true });
        } finally {
            setLoading(false);
        }
    }

    function handleParseToForm() {
        try {
            const parsed = parseCodingQuestionText(formatText);
            setEditingId(null);
            setForm(parsed);
            setAssignMode("form");
            setMessage({
                text: "Format parsed into form. Review and click Assign Coding Question.",
                isError: false
            });
        } catch (error) {
            setMessage({ text: error.message, isError: true });
        }
    }

    async function handleDirectFormatImport() {
        setLoading(true);
        setMessage({ text: "", isError: false });

        try {
            const parsed = parseCodingQuestionText(formatText);
            const data = await request(API, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(parsed)
            });

            setFormatText("");
            setMessage({
                text: data.message || "Formatted coding question assigned successfully.",
                isError: false
            });
            await reloadQuestions();
            if (admin?.refreshOverallResults) {
                await admin.refreshOverallResults();
            }
        } catch (error) {
            setMessage({ text: error.message, isError: true });
        } finally {
            setLoading(false);
        }
    }

    async function toggleQuestionActive(question) {
        try {
            const data = await request(`${API}/${question._id}/toggle`, {
                method: "PATCH"
            });
            setMessage({
                text: data.message || "Question status updated.",
                isError: false
            });
            await reloadQuestions();
            if (admin?.refreshOverallResults) {
                await admin.refreshOverallResults();
            }
        } catch (error) {
            setMessage({ text: error.message, isError: true });
        }
    }

    function deleteQuestion(question) {
        confirmAction(`Delete coding question "${question.title}"?`, async function () {
            try {
                const data = await request(`${API}/${question._id}`, {
                    method: "DELETE"
                });
                if (editingId === question._id) {
                    resetForm();
                }
                setMessage({
                    text: data.message || "Coding question deleted.",
                    isError: false
                });
                await reloadQuestions();
                if (admin?.refreshOverallResults) {
                    await admin.refreshOverallResults();
                }
            } catch (error) {
                setMessage({ text: error.message, isError: true });
            }
        });
    }

    function deleteAllCodingQuestions() {
        confirmAction(
            "Are you sure you want to delete ALL coding questions?",
            async function () {
                setLoading(true);
                try {
                    const data = await request(API, { method: "DELETE" });
                    resetForm();
                    setMessage({
                        text: data.message || "All coding questions deleted.",
                        isError: false
                    });
                    await reloadQuestions();
                    if (admin?.refreshOverallResults) {
                        await admin.refreshOverallResults();
                    }
                } catch (error) {
                    setMessage({ text: error.message, isError: true });
                } finally {
                    setLoading(false);
                }
            }
        );
    }

    return (
        <section className="import-card coding-admin">
            <div className="section-heading">
                <div>
                    <h2>
                        {view === "manage"
                            ? "Section 2: Coding Question Management"
                            : "Section 2: Import / Assign Coding Questions"}
                    </h2>
                    <p className="helper-text">
                        {view === "manage"
                            ? `Total Coding Questions: ${questions.length}`
                            : "Assign programming questions using the structured builder or quick text format."}
                    </p>
                </div>

                <div className="result-actions">
                    {showEditor && (
                        <>
                            <button
                                type="button"
                                className={assignMode === "form" ? "" : "secondary-button"}
                                onClick={() => setAssignMode("form")}
                            >
                                Structured Form
                            </button>
                            <button
                                type="button"
                                className={assignMode === "format" ? "" : "secondary-button"}
                                onClick={() => setAssignMode("format")}
                            >
                                Quick Text Format
                            </button>
                        </>
                    )}
                    {view === "manage" && onAddCoding && (
                        <button type="button" onClick={onAddCoding}>
                            + Import Coding Question
                        </button>
                    )}
                    <button type="button" className="secondary-button" onClick={reloadQuestions}>
                        Refresh
                    </button>
                    {showList && (
                        <button
                            type="button"
                            className="danger-button"
                            onClick={deleteAllCodingQuestions}
                            disabled={loading || questions.length === 0}
                        >
                            Delete All Coding
                        </button>
                    )}
                </div>
            </div>

            {message.text && (
                <p className={`message ${message.isError ? "error" : ""}`}>
                    {message.text}
                </p>
            )}

            {showEditor && (assignMode === "format" ? (
                <div className="coding-format-box">
                    <div className="section-heading">
                        <h3>Assign Coding Question via Text Format</h3>
                        <button
                            type="button"
                            className="secondary-button"
                            onClick={() => setFormatText(SAMPLE_FORMAT)}
                        >
                            Load Sample Format
                        </button>
                    </div>

                    <p className="helper-text">
                        Supported keys: <code>TITLE:</code>, <code>DIFFICULTY:</code>,{" "}
                        <code>MARKS:</code>, <code>TIME:</code>, <code>LANGUAGES:</code>,{" "}
                        <code>DESCRIPTION:</code>, <code>SAMPLE_INPUT:</code>,{" "}
                        <code>SAMPLE_OUTPUT:</code>, and <code>TESTCASE:</code> blocks with{" "}
                        <code>INPUT:</code>, <code>OUTPUT:</code>, <code>HIDDEN: true/false</code>.
                    </p>

                    <textarea
                        rows="14"
                        value={formatText}
                        onChange={e => setFormatText(e.target.value)}
                        placeholder={SAMPLE_FORMAT}
                    />

                    <div className="result-actions">
                        <button
                            type="button"
                            onClick={handleDirectFormatImport}
                            disabled={loading}
                        >
                            {loading ? "Assigning..." : "Assign Formatted Question"}
                        </button>
                        <button
                            type="button"
                            className="secondary-button"
                            onClick={handleParseToForm}
                            disabled={loading}
                        >
                            Parse &amp; Preview in Form
                        </button>
                    </div>
                </div>
            ) : (
                <form onSubmit={saveQuestion}>
                    {editingId && (
                        <div className="edit-banner">
                            <span>Editing Coding Question</span>
                            <button
                                type="button"
                                className="secondary-button"
                                onClick={resetForm}
                            >
                                Cancel Edit
                            </button>
                        </div>
                    )}

                    <div className="coding-form-grid">
                        <div className="form-field form-field-wide">
                            <label>Question Title</label>
                            <input
                                name="title"
                                value={form.title}
                                onChange={handleChange}
                                placeholder="Example: Find the largest number"
                                required
                            />
                        </div>

                        <div className="form-field">
                            <label>Difficulty</label>
                            <select
                                name="difficulty"
                                value={form.difficulty}
                                onChange={handleChange}
                            >
                                <option>Easy</option>
                                <option>Medium</option>
                                <option>Hard</option>
                            </select>
                        </div>

                        <div className="form-field">
                            <label>Maximum Marks</label>
                            <input
                                type="number"
                                name="marks"
                                min="1"
                                value={form.marks}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="form-field">
                            <label>Time Limit (minutes)</label>
                            <input
                                type="number"
                                name="timeLimit"
                                min="1"
                                value={form.timeLimit}
                                onChange={handleChange}
                                required
                            />
                        </div>
                    </div>

                    <div className="form-field">
                        <label>Allowed Languages</label>
                        <div className="coding-language-options">
                            {["python", "c", "cpp", "java"].map(language => (
                                <label key={language}>
                                    <input
                                        type="checkbox"
                                        checked={form.allowedLanguages.includes(language)}
                                        onChange={() => handleLanguageChange(language)}
                                    />
                                    {language.toUpperCase()}
                                </label>
                            ))}
                        </div>
                    </div>

                    <div className="form-field">
                        <label>Problem Description</label>
                        <textarea
                            name="description"
                            rows="5"
                            value={form.description}
                            onChange={handleChange}
                            placeholder="Describe the programming problem, constraints, and input/output format..."
                            required
                        />
                    </div>

                    <div className="coding-sample-grid">
                        <div className="form-field">
                            <label>Sample Input</label>
                            <textarea
                                name="sampleInput"
                                value={form.sampleInput}
                                onChange={handleChange}
                                rows="3"
                                placeholder="Example input shown to students"
                            />
                        </div>

                        <div className="form-field">
                            <label>Sample Output</label>
                            <textarea
                                name="sampleOutput"
                                value={form.sampleOutput}
                                onChange={handleChange}
                                rows="3"
                                placeholder="Expected sample output"
                            />
                        </div>
                    </div>

                    <div className="section-heading">
                        <h3>Test Cases ({form.testCases.length})</h3>
                        <button
                            type="button"
                            className="secondary-button"
                            onClick={addTestCase}
                        >
                            + Add Test Case
                        </button>
                    </div>

                    {form.testCases.map((test, index) => (
                        <div className="coding-testcase" key={index}>
                            <div className="section-heading">
                                <h4>
                                    Test Case {index + 1}{" "}
                                    <span className="badge-pill">
                                        {test.isHidden ? "Hidden" : "Visible"}
                                    </span>
                                </h4>
                                <button
                                    type="button"
                                    className="danger-button"
                                    onClick={() => removeTestCase(index)}
                                    disabled={form.testCases.length === 1}
                                >
                                    Remove
                                </button>
                            </div>

                            <div className="coding-sample-grid">
                                <div className="form-field">
                                    <label>Input</label>
                                    <textarea
                                        rows="2"
                                        value={test.input}
                                        onChange={e =>
                                            handleTestCaseChange(index, "input", e.target.value)
                                        }
                                    />
                                </div>

                                <div className="form-field">
                                    <label>Expected Output</label>
                                    <textarea
                                        rows="2"
                                        value={test.expectedOutput}
                                        onChange={e =>
                                            handleTestCaseChange(
                                                index,
                                                "expectedOutput",
                                                e.target.value
                                            )
                                        }
                                    />
                                </div>
                            </div>

                            <label>
                                <input
                                    type="checkbox"
                                    checked={test.isHidden}
                                    onChange={e =>
                                        handleTestCaseChange(
                                            index,
                                            "isHidden",
                                            e.target.checked
                                        )
                                    }
                                />
                                Hidden test case (evaluated only on Final Submit)
                            </label>
                        </div>
                    ))}

                    <div className="result-actions">
                        <button type="submit" disabled={loading}>
                            {loading
                                ? "Saving..."
                                : editingId
                                    ? "Update Coding Question"
                                    : "Assign Coding Question"}
                        </button>
                    </div>
                </form>
            ))}

            {showList && showEditor && <hr />}

            {showList && (questions.length === 0 ? (
                <p>No coding questions assigned.</p>
            ) : (
                <div className="table-container">
                    <table className="admin-table">
                        <thead>
                            <tr>
                                <th>S.No</th>
                                <th>Title</th>
                                <th>Difficulty</th>
                                <th>Marks</th>
                                <th>Time</th>
                                <th>Languages</th>
                                <th>Test Cases</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>

                        <tbody>
                            {questions.map((question, index) => {
                                const visibleCount = (question.testCases || []).filter(
                                    tc => tc.isHidden === false
                                ).length;
                                const hiddenCount =
                                    (question.testCases || []).length - visibleCount;

                                return (
                                    <tr key={question._id}>
                                        <td>{index + 1}</td>
                                        <td>
                                            <strong>{question.title}</strong>
                                        </td>
                                        <td>{question.difficulty}</td>
                                        <td>{question.marks}</td>
                                        <td>{question.timeLimit || 30}m</td>
                                        <td>
                                            {(question.allowedLanguages || [])
                                                .map(l => l.toUpperCase())
                                                .join(", ")}
                                        </td>
                                        <td>
                                            {visibleCount} Visible / {hiddenCount} Hidden
                                        </td>
                                        <td>
                                            <span
                                                className={
                                                    question.isActive !== false
                                                        ? "status-enabled"
                                                        : "status-disabled"
                                                }
                                            >
                                                {question.isActive !== false
                                                    ? "Active"
                                                    : "Inactive"}
                                            </span>
                                        </td>
                                        <td>
                                            <div className="table-actions">
                                                <button
                                                    type="button"
                                                    onClick={() => startEdit(question)}
                                                >
                                                    Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    className="secondary-button"
                                                    onClick={() =>
                                                        toggleQuestionActive(question)
                                                    }
                                                >
                                                    {question.isActive !== false
                                                        ? "Disable"
                                                        : "Enable"}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="danger-button"
                                                    onClick={() => deleteQuestion(question)}
                                                >
                                                    Delete
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            ))}
        </section>
    );
}

export default CodingQuestions;
