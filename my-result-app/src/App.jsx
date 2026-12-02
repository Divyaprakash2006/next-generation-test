import { useState } from "react";
import "./App.css";
import { useAdminDashboard } from "./super_Server.js";
import CodingQuestions from "./CodingQuestions";
import {
    LayoutDashboard,
    FileUp,
    ClipboardList,
    Users,
    ShieldCheck,
    Award,
    LogOut
} from "lucide-react";

function Message({ messages, name }) {
    const item = messages[name];
    if (!item) return null;

    return (
        <p className={`message ${item.isError ? "error" : ""}`}>
            {item.text}
        </p>
    );
}

function getExamModeInfo(mcqCount, activeCodingCount) {
    if (mcqCount === 0 && activeCodingCount === 0) {
        return {
            label: "Empty (No Questions Assigned)",
            description: "Students currently see the No Questions Available empty screen.",
            tone: "empty"
        };
    }
    if (mcqCount > 0 && activeCodingCount === 0) {
        return {
            label: "Section 1 Only (MCQ Only)",
            description: "Students see only the MCQ assessment.",
            tone: "mcq"
        };
    }
    if (mcqCount === 0 && activeCodingCount > 0) {
        return {
            label: "Section 2 Only (Coding Only)",
            description: "Students go directly to the Programming / Coding assessment.",
            tone: "coding"
        };
    }
    return {
        label: "2-Section Assessment (Section 1: MCQ + Section 2: Coding)",
        description: "Students complete Section 1 (MCQ) and can switch to Section 2 (Coding).",
        tone: "combined"
    };
}

function App() {
    const admin = useAdminDashboard();
    const [activePage, setActivePage] = useState("dashboard");
    const [questionTab, setQuestionTab] = useState("mcq");
    const [mcqSearch, setMcqSearch] = useState("");
    const [resultSearch, setResultSearch] = useState("");
    const [resultStatusFilter, setResultStatusFilter] = useState("ALL");
    const [selectedOverallStudent, setSelectedOverallStudent] = useState(null);

    const activeCodingCount = admin.codingQuestions.filter(
        q => q.isActive !== false
    ).length;

    const examMode = getExamModeInfo(admin.questionCount, activeCodingCount);

    const menuItems = [
        { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
        { id: "import", label: "Import Questions", icon: FileUp },
        { id: "questions", label: "Question Management", icon: ClipboardList },
        { id: "students", label: "Students", icon: Users },
        { id: "review", label: "Review Permission", icon: ShieldCheck },
        { id: "results", label: "Overall Results", icon: Award }
    ];

    function exportOverallCsv(rows) {
        const header = [
            "Roll Number",
            "Email",
            "Section 1 MCQ Score",
            "Section 1 MCQ Total",
            "Section 1 MCQ %",
            "Section 2 Coding Score",
            "Section 2 Coding Total",
            "Section 2 Coding %",
            "Overall Score",
            "Overall Total",
            "Overall %",
            "Status",
            "Email Status",
            "Last Activity"
        ];

        const csvRows = rows.map(r => [
            r.rollNumber,
            r.email || "",
            r.mcqScore,
            r.mcqTotal,
            r.mcqPercentage,
            r.codingScore,
            r.codingTotalMarks,
            r.codingPercentage,
            r.overallScore,
            r.overallTotal,
            r.overallPercentage,
            r.status,
            r.emailStatus || "pending",
            r.latestSubmittedAt ? new Date(r.latestSubmittedAt).toISOString() : ""
        ]);

        const csvContent = [header, ...csvRows]
            .map(row =>
                row
                    .map(cell => `"${String(cell).replace(/"/g, '""')}"`)
                    .join(",")
            )
            .join("\n");

        const blob = new Blob([csvContent], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "overall-assessment-results.csv";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    function renderPage() {
        switch (activePage) {
            case "dashboard":
                return (
                    <>
                        <h2>Dashboard</h2>
                        <p>
                            Welcome Admin. Manage Section 1 (MCQ), Section 2 (Coding),
                            Students, and Overall Results.
                        </p>

                        <div className={`mode-banner mode-${examMode.tone}`}>
                            <div>
                                <strong>Active Student Portal Mode: {examMode.label}</strong>
                                <p>{examMode.description}</p>
                            </div>
                        </div>

                        <div className="dashboard-cards">
                            <div className="dashboard-card">
                                <h3>{admin.questionCount}</h3>
                                <p>Section 1: MCQ Questions</p>
                            </div>

                            <div className="dashboard-card">
                                <h3>{activeCodingCount}</h3>
                                <p>
                                    Section 2: Active Coding ({admin.codingQuestions.length} Total)
                                </p>
                            </div>

                            <div className="dashboard-card">
                                <h3>{admin.students.length}</h3>
                                <p>Registered Students</p>
                            </div>

                            <div className="dashboard-card">
                                <h3>{admin.overallSummary.appearedCount}</h3>
                                <p>
                                    Students Appeared ({admin.overallSummary.avgOverallPercentage}% Avg)
                                </p>
                            </div>
                        </div>

                        <div className="import-card">
                            <h3>Quick Actions</h3>

                            <div className="quick-actions">
                                <button onClick={() => setActivePage("import")}>
                                    Import Questions (MCQ &amp; Coding)
                                </button>

                                <button onClick={() => setActivePage("questions")}>
                                    Question Management
                                </button>

                                <button onClick={() => setActivePage("students")}>
                                    Manage Students
                                </button>

                                <button onClick={() => setActivePage("results")}>
                                    View Overall Results
                                </button>
                            </div>
                        </div>
                    </>
                );

            case "import":
                return (
                    <>
                        <section className="import-card">
                            <h2>Test Title Settings</h2>

                            <input
                                type="text"
                                value={admin.quizTitle}
                                onChange={event =>
                                    admin.setQuizTitle(event.target.value)
                                }
                                placeholder="Enter quiz title"
                            />

                            <button onClick={admin.saveQuizTitle}>
                                Save Quiz Title
                            </button>

                            <Message messages={admin.messages} name="title" />
                        </section>

                        <div className={`mode-banner mode-${examMode.tone}`}>
                            <div>
                                <strong>Current Assessment: {examMode.label}</strong>
                                <p>
                                    Import Section 1 (MCQ) and/or Section 2 (Coding) questions on this page.
                                </p>
                            </div>
                        </div>

                        <section className="import-card">
                            <h2>Section 1: Import MCQ Questions</h2>

                            <div className="import-split-grid">
                                <div className="import-sub-box">
                                    <h3>Import MCQs from TXT File</h3>
                                    <p>Select a text file containing MCQ questions in AIKEN format.</p>

                                    <input
                                        type="file"
                                        accept=".txt,text/plain"
                                        onChange={event =>
                                            admin.setQuestionFile(
                                                event.target.files?.[0] || null
                                            )
                                        }
                                    />

                                    {admin.questionFile && (
                                        <p>Selected file: {admin.questionFile.name}</p>
                                    )}

                                    <button
                                        onClick={admin.handleTXTImport}
                                        disabled={admin.loading.txt}
                                    >
                                        {admin.loading.txt
                                            ? "Importing..."
                                            : "Import MCQ File"}
                                    </button>

                                    <Message messages={admin.messages} name="txt" />
                                </div>

                                <div className="import-sub-box">
                                    <h3>Manually Add MCQ Questions</h3>
                                    <p>Paste MCQ questions using the supported AIKEN format.</p>

                                    <textarea
                                        rows="10"
                                        value={admin.typedQuestions}
                                        onChange={event =>
                                            admin.setTypedQuestions(event.target.value)
                                        }
                                        onPaste={admin.handleQuestionPaste}
                                        placeholder={
                                            "1. What is HTML?\n\n" +
                                            "A. Programming language\n" +
                                            "B. Markup language\n" +
                                            "C. Database\n" +
                                            "D. Operating system\n\n" +
                                            "ANSWER: B"
                                        }
                                    />

                                    <p className="helper-text">
                                        Tip: Paste an image directly into this text area.
                                    </p>

                                    {admin.imagePasteMessage && (
                                        <p className="message">{admin.imagePasteMessage}</p>
                                    )}

                                    <button
                                        onClick={admin.handleTypedImport}
                                        disabled={admin.loading.typed}
                                    >
                                        {admin.loading.typed
                                            ? "Importing..."
                                            : "Import Typed MCQs"}
                                    </button>

                                    <Message messages={admin.messages} name="typed" />
                                </div>
                            </div>
                        </section>

                        <CodingQuestions admin={admin} view="import" />
                    </>
                );

            case "questions": {
                const normalizedMcqSearch = mcqSearch.trim().toLowerCase();
                const filteredMcqs = admin.mcqQuestions.filter(q => {
                    if (!normalizedMcqSearch) return true;
                    return (
                        (q.question || "").toLowerCase().includes(normalizedMcqSearch) ||
                        (q.options || []).some(opt =>
                            (opt.text || "").toLowerCase().includes(normalizedMcqSearch)
                        )
                    );
                });

                return (
                    <>
                        <div className={`mode-banner mode-${examMode.tone}`}>
                            <div>
                                <strong>Exam Structure: {examMode.label}</strong>
                                <p>{examMode.description}</p>
                            </div>
                        </div>

                        <div className="section-tabs">
                            <button
                                type="button"
                                className={questionTab === "mcq" ? "" : "secondary-button"}
                                onClick={() => setQuestionTab("mcq")}
                            >
                                Section 1: MCQ ({admin.questionCount})
                            </button>
                            <button
                                type="button"
                                className={questionTab === "coding" ? "" : "secondary-button"}
                                onClick={() => setQuestionTab("coding")}
                            >
                                Section 2: Coding ({activeCodingCount} Active / {admin.codingQuestions.length})
                            </button>
                        </div>

                        {questionTab === "mcq" ? (
                            <section className="import-card">
                                <div className="section-heading">
                                    <div>
                                        <h2>Section 1: MCQ Question Management</h2>
                                        <p className="helper-text">
                                            Total MCQ Questions: <strong>{admin.questionCount}</strong>
                                        </p>
                                    </div>

                                    <div className="result-actions">
                                        <button
                                            type="button"
                                            onClick={() => setActivePage("import")}
                                        >
                                            + Import MCQs
                                        </button>
                                        <button
                                            type="button"
                                            className="secondary-button"
                                            onClick={admin.refreshQuestionCount}
                                        >
                                            Refresh
                                        </button>
                                        <button
                                            type="button"
                                            className="danger-button"
                                            onClick={admin.handleDeleteAllQuestions}
                                            disabled={
                                                admin.loading.deleteQuestions ||
                                                admin.questionCount === 0
                                            }
                                        >
                                            {admin.loading.deleteQuestions
                                                ? "Deleting..."
                                                : "Delete All MCQs"}
                                        </button>
                                    </div>
                                </div>

                                <div className="results-toolbar">
                                    <input
                                        type="text"
                                        value={mcqSearch}
                                        onChange={e => setMcqSearch(e.target.value)}
                                        placeholder="Search MCQ questions or options..."
                                    />
                                </div>

                                <Message messages={admin.messages} name="questions" />

                                <div className="table-container">
                                    <table className="admin-table">
                                        <thead>
                                            <tr>
                                                <th>S.No</th>
                                                <th>Question</th>
                                                <th>Options</th>
                                                <th>Answer</th>
                                                <th>Image</th>
                                                <th>Action</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredMcqs.length === 0 ? (
                                                <tr>
                                                    <td colSpan="6">
                                                        No MCQ questions found. Import questions or switch to Section 2: Coding.
                                                    </td>
                                                </tr>
                                            ) : (
                                                filteredMcqs.map((q, index) => (
                                                    <tr key={q._id || index}>
                                                        <td>{index + 1}</td>
                                                        <td className="mcq-question-cell">{q.question}</td>
                                                        <td>
                                                            <ul className="mcq-options-preview">
                                                                {(q.options || []).map(opt => (
                                                                    <li
                                                                        key={opt.letter}
                                                                        className={
                                                                            opt.letter === q.answer
                                                                                ? "correct-opt"
                                                                                : ""
                                                                        }
                                                                    >
                                                                        <strong>{opt.letter}.</strong> {opt.text}
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        </td>
                                                        <td>
                                                            <span className="badge-pill">{q.answer}</span>
                                                        </td>
                                                        <td>{q.imageUrl ? "Yes" : "—"}</td>
                                                        <td>
                                                            <button
                                                                type="button"
                                                                className="danger-button"
                                                                onClick={() =>
                                                                    admin.handleDeleteMcqQuestion(q)
                                                                }
                                                            >
                                                                Delete
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        ) : (
                            <CodingQuestions
                                admin={admin}
                                view="manage"
                                onAddCoding={() => setActivePage("import")}
                            />
                        )}
                    </>
                );
            }

            case "students":
                return (
                    <>
                        <h2>Student Management</h2>

                        <section className="import-card">
                            <h3>Add Student Manually</h3>

                            <form onSubmit={admin.handleAddStudent}>
                                <input
                                    type="text"
                                    name="rollNumber"
                                    placeholder="Enter student roll number"
                                />
                                <input
                                    type="email"
                                    name="email"
                                    placeholder="Enter student email address"
                                    required
                                />
                                <input
                                    type="password"
                                    name="studentPassword"
                                    placeholder="Enter student password"
                                />

                                <button
                                    type="submit"
                                    disabled={admin.loading.addStudent}
                                >
                                    {admin.loading.addStudent ? "Adding..." : "Add Student"}
                                </button>
                            </form>

                            <Message messages={admin.messages} name="addStudent" />
                        </section>

                        <section className="import-card">
                            <h3>Import Students from CSV</h3>
                            <p>Required columns: Roll Number, Email and Password.</p>

                            <button
                                type="button"
                                onClick={admin.downloadStudentCSVTemplate}
                            >
                                Download CSV Template
                            </button>

                            <input
                                type="file"
                                accept=".csv,text/csv"
                                onChange={event =>
                                    admin.setStudentCSVFile(
                                        event.target.files?.[0] || null
                                    )
                                }
                            />

                            {admin.studentCSVFile && (
                                <p>Selected file: {admin.studentCSVFile.name}</p>
                            )}

                            <button
                                onClick={admin.handleCSVImport}
                                disabled={admin.loading.csv}
                            >
                                {admin.loading.csv ? "Importing..." : "Import Students"}
                            </button>

                            <Message messages={admin.messages} name="csv" />
                        </section>

                        <section className="import-card">
                            <div className="section-heading">
                                <h3>Registered Students ({admin.students.length})</h3>

                                <button
                                    onClick={admin.refreshStudents}
                                    disabled={admin.loading.students}
                                >
                                    Refresh Students
                                </button>
                            </div>

                            <div className="table-container">
                                <table className="admin-table">
                                    <thead>
                                        <tr>
                                            <th>S.No</th>
                                            <th>Roll Number</th>
                                            <th>Email</th>
                                            <th>Status</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {admin.students.length === 0 ? (
                                            <tr>
                                                <td colSpan="5">No students registered.</td>
                                            </tr>
                                        ) : (
                                            admin.students.map((student, index) => (
                                                <tr key={student._id}>
                                                    <td>{index + 1}</td>
                                                    <td>{student.rollNumber}</td>
                                                    <td>{student.email || "—"}</td>
                                                    <td>
                                                        {student.isActive ? "Active" : "Inactive"}
                                                    </td>
                                                    <td>
                                                        <button
                                                            className="danger-button"
                                                            onClick={() =>
                                                                admin.handleDeleteStudent(student)
                                                            }
                                                        >
                                                            Delete
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <Message messages={admin.messages} name="students" />
                        </section>
                    </>
                );

            case "review":
                return (
                    <section className="import-card">
                        <h2>Student Answer Review Permission</h2>

                        <p>
                            Allow students to view correct MCQ answers after completing the test.
                        </p>

                        <p>
                            Current Status:{" "}
                            <strong
                                className={
                                    admin.reviewEnabled ? "status-enabled" : "status-disabled"
                                }
                            >
                                {admin.reviewEnabled ? "Enabled" : "Disabled"}
                            </strong>
                        </p>

                        <button
                            onClick={admin.handleToggleReview}
                            disabled={admin.loading.review}
                        >
                            {admin.loading.review
                                ? "Updating..."
                                : admin.reviewEnabled
                                    ? "Disable Student Review"
                                    : "Enable Student Review"}
                        </button>

                        <Message messages={admin.messages} name="review" />
                    </section>
                );

            case "results": {
                const searchLower = resultSearch.trim().toLowerCase();
                const filteredOverall = admin.overallResults.filter(row => {
                    const matchesSearch =
                        !searchLower ||
                        (row.rollNumber || "").toLowerCase().includes(searchLower) ||
                        (row.email || "").toLowerCase().includes(searchLower);
                    const matchesStatus =
                        resultStatusFilter === "ALL" || row.status === resultStatusFilter;
                    return matchesSearch && matchesStatus;
                });

                return (
                    <>
                        <div className="dashboard-cards results-kpi-grid">
                            <div className="dashboard-card">
                                <h3>{admin.overallSummary.totalStudents}</h3>
                                <p>Total Students</p>
                            </div>
                            <div className="dashboard-card">
                                <h3>{admin.overallSummary.appearedCount}</h3>
                                <p>Appeared</p>
                            </div>
                            <div className="dashboard-card">
                                <h3>{admin.overallSummary.avgOverallPercentage}%</h3>
                                <p>Average Overall Score</p>
                            </div>
                            <div className="dashboard-card">
                                <h3>
                                    {admin.overallSummary.maxMcqTotal} +{" "}
                                    {admin.overallSummary.maxCodingTotal}
                                </h3>
                                <p>Max Marks (Sec 1 + Sec 2)</p>
                            </div>
                        </div>

                        <section className="import-card">
                            <div className="section-heading">
                                <div>
                                    <h2>Overall Student Assessment Results</h2>
                                    <p className="helper-text">
                                        Unified leaderboard across Section 1 (MCQ) and Section 2 (Coding).
                                    </p>
                                </div>

                                <div className="result-actions">
                                    <button
                                        type="button"
                                        onClick={admin.refreshOverallResults}
                                        disabled={admin.loading.overallResults}
                                    >
                                        {admin.loading.overallResults
                                            ? "Refreshing..."
                                            : "Refresh Results"}
                                    </button>
                                    <button
                                        type="button"
                                        className="secondary-button"
                                        onClick={() => exportOverallCsv(filteredOverall)}
                                        disabled={filteredOverall.length === 0}
                                    >
                                        Export Overall CSV
                                    </button>
                                    <button
                                        type="button"
                                        onClick={admin.handleSendAllResultEmails}
                                        disabled={admin.loading.sendAllEmails}
                                    >
                                        {admin.loading.sendAllEmails
                                            ? "Sending..."
                                            : "Send All Emails"}
                                    </button>
                                    <button
                                        type="button"
                                        className="danger-button"
                                        onClick={admin.handleDeleteAllResults}
                                        disabled={
                                            admin.loading.deleteResults ||
                                            admin.overallSummary.appearedCount === 0
                                        }
                                    >
                                        {admin.loading.deleteResults
                                            ? "Deleting..."
                                            : "Delete All Results"}
                                    </button>
                                </div>
                            </div>

                            <div className="results-toolbar">
                                <input
                                    type="text"
                                    value={resultSearch}
                                    onChange={e => setResultSearch(e.target.value)}
                                    placeholder="Search by roll number or email..."
                                />
                                <select
                                    value={resultStatusFilter}
                                    onChange={e => setResultStatusFilter(e.target.value)}
                                >
                                    <option value="ALL">All Statuses</option>
                                    <option value="Completed">Completed</option>
                                    <option value="Partial">Partial</option>
                                    <option value="Not Attempted">Not Attempted</option>
                                </select>
                            </div>

                            <Message messages={admin.messages} name="results" />

                            <div className="table-container">
                                <table className="admin-table">
                                    <thead>
                                        <tr>
                                            <th>Rank</th>
                                            <th>Roll Number</th>
                                            <th>Email</th>
                                            <th>Sec 1: MCQ</th>
                                            <th>Sec 2: Coding</th>
                                            <th>Overall Score</th>
                                            <th>Overall %</th>
                                            <th>Status</th>
                                            <th>Email Status</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {filteredOverall.length === 0 ? (
                                            <tr>
                                                <td colSpan="10">No student results found.</td>
                                            </tr>
                                        ) : (
                                            filteredOverall.map((row, index) => (
                                                <tr key={row.rollNumber}>
                                                    <td>{index + 1}</td>
                                                    <td>
                                                        <strong>{row.rollNumber}</strong>
                                                    </td>
                                                    <td>{row.email || "—"}</td>
                                                    <td>
                                                        {row.mcqAttempted
                                                            ? `${row.mcqScore} / ${row.mcqTotal} (${row.mcqPercentage}%)`
                                                            : "Not Attempted"}
                                                    </td>
                                                    <td>
                                                        {row.codingAttempted
                                                            ? `${row.codingScore} / ${row.codingTotalMarks} (${row.codingPercentage}%)`
                                                            : "Not Attempted"}
                                                    </td>
                                                    <td>
                                                        <strong>
                                                            {row.overallScore} / {row.overallTotal}
                                                        </strong>
                                                    </td>
                                                    <td>
                                                        <strong>{row.overallPercentage}%</strong>
                                                    </td>
                                                    <td>
                                                        <span
                                                            className={
                                                                row.status === "Completed"
                                                                    ? "status-enabled"
                                                                    : row.status === "Partial"
                                                                        ? "status-partial"
                                                                        : "status-disabled"
                                                            }
                                                        >
                                                            {row.status}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        {row.mcqAttempted
                                                            ? row.emailStatus || "pending"
                                                            : "—"}
                                                    </td>
                                                    <td>
                                                        <div className="table-actions">
                                                            <button
                                                                type="button"
                                                                className="secondary-button"
                                                                onClick={() =>
                                                                    setSelectedOverallStudent(row)
                                                                }
                                                            >
                                                                Details
                                                            </button>
                                                            {row.mcqAttempted && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        admin.handleSendResultEmail(row)
                                                                    }
                                                                    disabled={
                                                                        admin.loading.sendingResultId ===
                                                                            row.mcqResultId ||
                                                                        row.emailStatus === "sent"
                                                                    }
                                                                >
                                                                    {admin.loading.sendingResultId ===
                                                                    row.mcqResultId
                                                                        ? "Sending..."
                                                                        : row.emailStatus === "sent"
                                                                            ? "Sent"
                                                                            : "Email"}
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </section>

                        {selectedOverallStudent && (
                            <div className="confirm-box" role="presentation">
                                <div
                                    className="confirm-content detail-modal"
                                    role="dialog"
                                    aria-modal="true"
                                >
                                    <div className="section-heading">
                                        <h3>
                                            Student Overall Report —{" "}
                                            {selectedOverallStudent.rollNumber}
                                        </h3>
                                        <button
                                            type="button"
                                            className="secondary-button"
                                            onClick={() => setSelectedOverallStudent(null)}
                                        >
                                            Close
                                        </button>
                                    </div>

                                    <p>
                                        <strong>Email:</strong>{" "}
                                        {selectedOverallStudent.email || "N/A"} |{" "}
                                        <strong>Overall:</strong>{" "}
                                        {selectedOverallStudent.overallScore} /{" "}
                                        {selectedOverallStudent.overallTotal} (
                                        {selectedOverallStudent.overallPercentage}%)
                                    </p>

                                    <div className="detail-section-box">
                                        <h4>Section 1: MCQ</h4>
                                        {selectedOverallStudent.mcqAttempted ? (
                                            <p>
                                                Score:{" "}
                                                <strong>{selectedOverallStudent.mcqScore}</strong> /{" "}
                                                {selectedOverallStudent.mcqTotal} (
                                                {selectedOverallStudent.mcqPercentage}%) — Email:{" "}
                                                {selectedOverallStudent.emailStatus}
                                            </p>
                                        ) : (
                                            <p>Not attempted.</p>
                                        )}
                                    </div>

                                    <div className="detail-section-box">
                                        <h4>
                                            Section 2: Coding ({selectedOverallStudent.codingScore}{" "}
                                            / {selectedOverallStudent.codingTotalMarks})
                                        </h4>

                                        {selectedOverallStudent.codingSubmissions.length === 0 ? (
                                            <p>No coding submissions.</p>
                                        ) : (
                                            selectedOverallStudent.codingSubmissions.map(sub => (
                                                <div key={sub._id} className="coding-sub-card">
                                                    <div className="section-heading">
                                                        <strong>{sub.questionTitle}</strong>
                                                        <span>
                                                            {sub.language.toUpperCase()} |{" "}
                                                            {sub.passedCases}/{sub.totalCases} Cases
                                                            |{" "}
                                                            <strong>
                                                                {sub.score}/{sub.totalMarks}
                                                            </strong>{" "}
                                                            ({sub.status})
                                                        </span>
                                                    </div>
                                                    <pre className="code-preview-block">
                                                        {sub.sourceCode}
                                                    </pre>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}
                    </>
                );
            }

            default:
                return <h2>Page not found</h2>;
        }
    }

    if (!admin.loggedIn) {
        return (
            <div className="admin-page">
                <header className="admin-header">
                    <a href="/" className="logo-link">
                        <img src="logo.svg" alt="Quiz Logo" className="logo" />
                    </a>
                    <a href="/" className="student-link">
                        Student Portal
                    </a>
                </header>

                <main className="admin-container">
                    <form
                        className="admin-login-card"
                        onSubmit={admin.handleAdminLogin}
                    >
                        <h2>Admin Login</h2>
                        <p>Enter your admin password to continue.</p>

                        <input
                            type="password"
                            value={admin.loginPassword}
                            onChange={event =>
                                admin.setLoginPassword(event.target.value)
                            }
                            placeholder="Enter admin password"
                            autoComplete="current-password"
                        />

                        <button type="submit" disabled={admin.loading?.login}>
                            {admin.loading?.login ? "Checking..." : "Login"}
                        </button>

                        <Message messages={admin.messages} name="admin" />
                    </form>
                </main>
            </div>
        );
    }

    return (
        <div className="admin-layout">
            <aside className="admin-sidebar">
                <div className="sidebar-logo">
                    <img src="logo.svg" alt="Quiz Logo" />
                </div>

                <p className="sidebar-label">MAIN MENU</p>

                <nav className="sidebar-nav">
                    {menuItems.map(item => {
                        const Icon = item.icon;
                        return (
                            <button
                                key={item.id}
                                className={
                                    activePage === item.id
                                        ? "sidebar-link active"
                                        : "sidebar-link"
                                }
                                onClick={() => setActivePage(item.id)}
                            >
                                <Icon size={20} strokeWidth={1.8} />
                                <span>{item.label}</span>
                            </button>
                        );
                    })}
                </nav>

                <div className="sidebar-bottom">
                    <button
                        className="sidebar-link logout-link"
                        onClick={admin.handleLogout}
                    >
                        <LogOut size={20} />
                        <span>Logout</span>
                    </button>
                </div>
            </aside>

            <main className="admin-main">
                <header className="admin-topbar">
                    <div>
                        <h3>
                            {menuItems.find(item => item.id === activePage)?.label}
                        </h3>
                        <p>
                            Test Management System — Section 1 (MCQ) &amp; Section 2 (Coding)
                        </p>
                    </div>

                    <span className="admin-profile">Admin</span>
                </header>

                <div className="admin-content">
                    <Message messages={admin.messages} name="dashboard" />
                    {renderPage()}
                </div>
            </main>

            {admin.confirmOpen && (
                <div className="confirm-box" role="presentation">
                    <div
                        className="confirm-content"
                        role="dialog"
                        aria-modal="true"
                    >
                        <h3>Confirmation</h3>
                        <p>{admin.confirmMessage}</p>
                        <div className="confirm-buttons">
                            <button onClick={admin.confirmYes}>Yes</button>
                            <button
                                className="secondary-button"
                                onClick={admin.confirmNo}
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default App;
