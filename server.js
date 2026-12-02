/* =====================================================
   TESTZEN - COMPLETE SERVER.JS
   Node.js + Express + MongoDB
===================================================== */

/* =========================================
   1. IMPORT PACKAGES AND CONFIGURATION
========================================= */

const dotenv = require("dotenv");
dotenv.config();

const express = require("express");
const mongoose = require("mongoose");
const sendQuizResult = require("./email");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;

const app = express();

app.use(express.json({ limit: "10mb" }));

// React Admin build folder
const adminBuildPath = path.join(__dirname, "my-result-app", "dist");

// Serve React Admin assets
app.use("/2026admin", express.static(adminBuildPath));

// React Admin URL and SPA fallback
app.get(/^\/2026admin(?:\/.*)?$/, function (req, res, next) {
  res.sendFile(path.join(adminBuildPath, "index.html"), function (error) {
    if (error) {
      console.error("React Admin loading error:", error.message);
      next(error);
    }
  });
});

// Student quiz static files
app.use(express.static(__dirname));

app.get("/", function (req, res) {
  res.sendFile(path.join(__dirname, "quiz.html"));
});

/* =========================================
   2. QUESTION MODEL
========================================= */

const optionSchema = new mongoose.Schema(
  {
    letter: {
      type: String,
      required: true,
      trim: true,
    },

    text: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false },
);

const questionSchema = new mongoose.Schema({
  question: {
    type: String,
    required: true,
    trim: true,
  },

  options: {
    type: [optionSchema],
    required: true,
  },

  answer: {
    type: String,
    required: true,
    trim: true,
    uppercase: true,
  },

  imageUrl: {
    type: String,
    default: "",
  },
});

const Question = mongoose.model("Question", questionSchema);

/* =========================================
   3. STUDENT MODEL
========================================= */

const studentSchema = new mongoose.Schema({
  rollNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true,
  },

  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
  },

  password: {
    type: String,
    required: true,
  },

  isActive: {
    type: Boolean,
    default: true,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const Student = mongoose.model("Student", studentSchema);

/* =========================================
   4. QUIZ RESULT MODEL
========================================= */

const resultSchema = new mongoose.Schema({
  rollNumber: {
    type: String,
    required: true,
  },

  studentName: {
    type: String,
    required: true,
  },

  email: {
    type: String,
    trim: true,
    lowercase: true,
    default: "",
  },

  emailStatus: {
    type: String,
    enum: ["pending", "sending", "sent", "failed"],
    default: "pending",
  },

  emailSentAt: {
    type: Date,
    default: null,
  },

  emailError: {
    type: String,
    default: "",
  },

  score: {
    type: Number,
    required: true,
  },

  total: {
    type: Number,
    required: true,
  },

  percentage: {
    type: Number,
    required: true,
  },

  feedback: {
    type: [mongoose.Schema.Types.Mixed],
    default: [],
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const Result = mongoose.model("Result", resultSchema);

/* =========================================
   5. CODING QUESTION MODEL
========================================= */

const codingQuestionSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
  },

  description: {
    type: String,
    required: true,
  },

  allowedLanguages: {
    type: [String],
    default: ["python", "c", "cpp", "java"],
  },

  difficulty: {
    type: String,
    enum: ["Easy", "Medium", "Hard"],
    default: "Easy",
  },

  marks: {
    type: Number,
    required: true,
    min: 1,
  },

  timeLimit: {
    type: Number,
    default: 30,
  },

  sampleInput: {
    type: String,
    default: "",
  },

  sampleOutput: {
    type: String,
    default: "",
  },

  testCases: [
    {
      input: String,
      expectedOutput: String,
      isHidden: {
        type: Boolean,
        default: true,
      },
    },
  ],

  isActive: {
    type: Boolean,
    default: true,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const CodingQuestion = mongoose.model("CodingQuestion", codingQuestionSchema);

/* =========================================
   6. CODING RESULT MODEL
========================================= */

const codingResultSchema = new mongoose.Schema({
  questionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "CodingQuestion",
    required: true,
  },

  studentRollNumber: {
    type: String,
    default: "Unknown",
  },

  studentId: {
    type: String,
    default: "",
  },

  language: {
    type: String,
    required: true,
  },

  sourceCode: {
    type: String,
    required: true,
  },

  score: {
    type: Number,
    default: 0,
  },

  totalMarks: {
    type: Number,
    required: true,
  },

  passedCases: {
    type: Number,
    default: 0,
  },

  totalCases: {
    type: Number,
    default: 0,
  },

  status: {
    type: String,
    default: "Submitted",
  },

  submittedAt: {
    type: Date,
    default: Date.now,
  },
});

const CodingResult = mongoose.model("CodingResult", codingResultSchema);

/* =========================================
   7. SETTINGS MODEL
========================================= */

const settingSchema = new mongoose.Schema({
  reviewEnabled: {
    type: Boolean,
    default: false,
  },

  testTitle: {
    type: String,
    default: "Online Examination",
  },
});

const Setting = mongoose.model("Setting", settingSchema);

/* =========================================
   8. API CACHE CONTROL
========================================= */

app.use("/api", function (req, res, next) {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.set("Pragma", "no-cache");
  res.set("Expires", "0");

  next();
});

/* =========================================
   9. ADMIN AUTHENTICATION
========================================= */

function checkAdmin(req, res, next) {
  const password = req.get("x-admin-password");

  if (!process.env.ADMIN_PASSWORD) {
    return res.status(500).json({
      success: false,
      message: "ADMIN_PASSWORD is missing from .env.",
    });
  }

  if (password !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({
      success: false,
      message: "Invalid admin password. Please log in again.",
    });
  }

  next();
}

/* =========================================
   10. STUDENT AUTHENTICATION
========================================= */

function checkStudent(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Please log in to continue.",
      });
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.student = decoded;

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Student session expired. Please log in again.",
    });
  }
}

/* =========================================
   11. COMPILER CONFIGURATION
========================================= */

const codingLanguages = {
  c: "c",
  cpp: "cpp",
  java: "java",
  python: "python3",
};

/* =========================================
   12. CLOUDINARY CONFIGURATION
========================================= */

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

console.log("Cloudinary Configuration:");
console.log("Cloud Name:", cloudinary.config().cloud_name);
console.log("API Key Loaded:", Boolean(cloudinary.config().api_key));
console.log("API Secret Loaded:", Boolean(cloudinary.config().api_secret));

if (
  !cloudinary.config().cloud_name ||
  !cloudinary.config().api_key ||
  !cloudinary.config().api_secret
) {
  console.log("ERROR: Cloudinary credentials are missing.");
}

/* =========================================
   13. CLOUDINARY IMAGE UPLOAD
========================================= */

function uploadImageToCloudinary(buffer) {
  return new Promise(function (resolve, reject) {
    cloudinary.uploader
      .upload_stream(
        {
          folder: "quiz-question-images",
          resource_type: "image",
        },
        function (error, result) {
          if (error) {
            reject(error);
          } else {
            resolve(result);
          }
        },
      )
      .end(buffer);
  });
}

const imageUpload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024,
  },

  fileFilter: function (req, file, cb) {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only JPG, PNG, WEBP and GIF images are allowed."));
    }
  },
});

app.post("/api/admin/upload-image", checkAdmin, function (req, res) {
  imageUpload.single("image")(req, res, async function (error) {
    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Please paste an image.",
        });
      }

      const result = await uploadImageToCloudinary(req.file.buffer);

      res.json({
        success: true,
        imageUrl: result.secure_url,
      });
    } catch (error) {
      console.error("Cloudinary upload error:", error);

      res.status(500).json({
        success: false,
        message: error.message,
        status: error.http_code || null,
      });
    }
  });
});

/* =========================================
   14. TEST TITLE APIs
========================================= */

// Student: Get test title
app.get("/api/quiz/test-title", async function (req, res) {
  try {
    let setting = await Setting.findOne();

    if (!setting) {
      setting = await Setting.create({
        testTitle: "Online Examination",
      });
    }

    res.json({
      testTitle: setting.testTitle || "Online Examination",
    });
  } catch (error) {
    console.error("Student test title error:", error);

    res.status(500).json({
      message: "Unable to fetch test title",
    });
  }
});

// Admin: Get test title
app.get("/api/admin/test-title", checkAdmin, async function (req, res) {
  try {
    let setting = await Setting.findOne();

    if (!setting) {
      setting = await Setting.create({
        testTitle: "Online Examination",
      });
    }

    res.json({
      testTitle: setting.testTitle || "Online Examination",
    });
  } catch (error) {
    console.error("Admin test title error:", error);

    res.status(500).json({
      message: "Unable to fetch test title",
    });
  }
});

// Admin: Save test title
app.post("/api/admin/test-title", checkAdmin, async function (req, res) {
  try {
    const testTitle = req.body.testTitle;

    if (typeof testTitle !== "string" || !testTitle.trim()) {
      return res.status(400).json({
        message: "Test title is required",
      });
    }

    if (testTitle.trim().length > 150) {
      return res.status(400).json({
        message: "Test title cannot exceed 150 characters",
      });
    }

    const setting = await Setting.findOneAndUpdate(
      {},
      {
        $set: {
          testTitle: testTitle.trim(),
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      },
    );

    res.json({
      message: "Test title saved successfully",
      testTitle: setting.testTitle,
    });
  } catch (error) {
    console.error("Save test title error:", error);

    res.status(500).json({
      message: "Unable to save test title",
    });
  }
});

/* =========================================
   15. ADMIN LOGIN API
========================================= */

app.post("/api/admin/login", function (req, res) {
  const password = req.body?.password;

  if (!process.env.ADMIN_PASSWORD) {
    return res.status(500).json({
      success: false,
      message: "ADMIN_PASSWORD is missing from .env.",
    });
  }

  if (typeof password !== "string" || password !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({
      success: false,
      message: "Incorrect admin password.",
    });
  }

  res.json({
    success: true,
    message: "Admin login successful.",
  });
});

/* =========================================
   16. STUDENT LOGIN API
========================================= */

app.post("/api/student/login", async function (req, res) {
  try {
    const rollNumber = String(req.body?.rollNumber || "")
      .trim()
      .toUpperCase();

    const password = req.body?.password;

    if (!rollNumber || typeof password !== "string" || !password) {
      return res.status(400).json({
        success: false,
        message: "Enter your roll number and password.",
      });
    }

    const student = await Student.findOne({
      rollNumber: rollNumber,
    });

    if (!student || !student.isActive) {
      return res.status(401).json({
        success: false,
        message: "Invalid roll number or password.",
      });
    }

    const passwordMatch = await bcrypt.compare(password, student.password);

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid roll number or password.",
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "JWT_SECRET is missing from .env.",
      });
    }

    const token = jwt.sign(
      {
        studentId: student._id.toString(),
        rollNumber: student.rollNumber,
        email: student.email,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "8h",
      },
    );

    res.json({
      success: true,
      message: "Login successful.",
      token: token,
      rollNumber: student.rollNumber,
    });
  } catch (error) {
    console.error("Student login error:", error);

    res.status(500).json({
      success: false,
      message: "Student login failed.",
    });
  }
});

/* =========================================
   17. ADMIN: ADD ONE STUDENT
========================================= */

app.post("/api/admin/students", checkAdmin, async function (req, res) {
  try {
    const rollNumber = String(req.body?.rollNumber || "")
      .trim()
      .toUpperCase();

    const email = String(req.body?.email || "")
      .trim()
      .toLowerCase();

    const password = req.body?.password;

    if (
      !rollNumber ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== "string" ||
      password.length < 4
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Enter a valid roll number, email address, and password with at least 4 characters.",
      });
    }

    const existingStudent = await Student.findOne({
      $or: [{ rollNumber: rollNumber }, { email: email }],
    });

    if (existingStudent) {
      return res.status(409).json({
        success: false,
        message:
          existingStudent.rollNumber === rollNumber
            ? "This roll number already exists."
            : "This email address is already registered.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await Student.create({
      rollNumber: rollNumber,
      email: email,
      password: hashedPassword,
    });

    res.status(201).json({
      success: true,
      message: "Student added successfully.",
    });
  } catch (error) {
    console.error("Add student error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to add student.",
    });
  }
});

/* =========================================
   18. ADMIN: IMPORT MULTIPLE STUDENTS
========================================= */

app.post("/api/admin/import-students", checkAdmin, async function (req, res) {
  try {
    const students = req.body?.students;

    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No student records received.",
      });
    }

    if (students.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Import a maximum of 1000 students at a time.",
      });
    }

    const seenRollNumbers = new Set();
    const seenEmails = new Set();
    const cleanStudents = [];

    for (let i = 0; i < students.length; i++) {
      const rollNumber = String(students[i]?.rollNumber || "")
        .trim()
        .toUpperCase();

      const email = String(students[i]?.email || "")
        .trim()
        .toLowerCase();

      const password = students[i]?.password;

      if (
        !rollNumber ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        typeof password !== "string" ||
        password.length < 4
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid details in row " +
            (i + 1) +
            ". Check roll number, email, and password.",
        });
      }

      if (seenRollNumbers.has(rollNumber)) {
        return res.status(400).json({
          success: false,
          message: "Duplicate roll number: " + rollNumber,
        });
      }

      if (seenEmails.has(email)) {
        return res.status(400).json({
          success: false,
          message: "Duplicate email address: " + email,
        });
      }

      seenRollNumbers.add(rollNumber);
      seenEmails.add(email);

      cleanStudents.push({
        rollNumber: rollNumber,
        email: email,
        password: password,
      });
    }

    let added = 0;
    let skipped = 0;

    for (const student of cleanStudents) {
      const existing = await Student.findOne({
        $or: [{ rollNumber: student.rollNumber }, { email: student.email }],
      });

      if (existing) {
        skipped++;
        continue;
      }

      const hashedPassword = await bcrypt.hash(student.password, 10);

      await Student.create({
        rollNumber: student.rollNumber,
        email: student.email,
        password: hashedPassword,
      });

      added++;
    }

    res.json({
      success: true,
      added: added,
      skipped: skipped,
      message:
        added +
        " students added. " +
        skipped +
        " existing roll numbers or email addresses skipped.",
    });
  } catch (error) {
    console.error("Student import error:", error);

    res.status(500).json({
      success: false,
      message: "Student import failed.",
    });
  }
});

/* =========================================
   19. ADMIN: GET STUDENTS
========================================= */

app.get("/api/admin/students", checkAdmin, async function (req, res) {
  try {
    const students = await Student.find()
      .select("rollNumber email isActive createdAt")
      .sort({ rollNumber: 1 })
      .lean();

    res.json({
      success: true,
      students: students,
    });
  } catch (error) {
    console.error("Get students error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to load students.",
    });
  }
});

/* =========================================
   20. ADMIN: DELETE STUDENT
========================================= */

app.delete("/api/admin/students/:id", checkAdmin, async function (req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID.",
      });
    }

    const student = await Student.findByIdAndDelete(req.params.id);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found.",
      });
    }

    res.json({
      success: true,
      message: "Student deleted successfully.",
    });
  } catch (error) {
    console.error("Delete student error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to delete student.",
    });
  }
});

/* =========================================
   21. ADMIN: UPLOAD MCQ QUESTIONS
========================================= */

app.post("/api/admin/questions", checkAdmin, async function (req, res) {
  try {
    const questions = req.body?.questions;

    if (!Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid question list.",
      });
    }

    const cleanQuestions = [];

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];

      if (
        !q ||
        typeof q.question !== "string" ||
        !q.question.trim() ||
        !Array.isArray(q.options) ||
        q.options.length < 2 ||
        typeof q.answer !== "string"
      ) {
        return res.status(400).json({
          success: false,
          message: "Question " + (i + 1) + " has invalid data.",
        });
      }

      const options = [];
      const usedLetters = new Set();

      for (const option of q.options) {
        if (
          !option ||
          typeof option.letter !== "string" ||
          typeof option.text !== "string"
        ) {
          return res.status(400).json({
            success: false,
            message: "Invalid option in question " + (i + 1) + ".",
          });
        }

        const letter = option.letter.trim().toUpperCase();
        const text = option.text.trim();

        if (!/^[A-Z]$/.test(letter) || !text) {
          return res.status(400).json({
            success: false,
            message: "Invalid option in question " + (i + 1) + ".",
          });
        }

        if (usedLetters.has(letter)) {
          return res.status(400).json({
            success: false,
            message: "Duplicate option letter in question " + (i + 1) + ".",
          });
        }

        usedLetters.add(letter);

        options.push({
          letter: letter,
          text: text,
        });
      }

      const answer = q.answer.trim().toUpperCase();

      if (!usedLetters.has(answer)) {
        return res.status(400).json({
          success: false,
          message: "Correct answer is invalid in question " + (i + 1) + ".",
        });
      }

      const imageUrl = typeof q.imageUrl === "string" ? q.imageUrl.trim() : "";

      cleanQuestions.push({
        question: q.question.trim(),
        options: options,
        answer: answer,
        imageUrl: imageUrl,
      });
    }

    await Question.deleteMany({});
    await Question.insertMany(cleanQuestions);

    res.json({
      success: true,
      message: cleanQuestions.length + " questions uploaded successfully.",
      total: cleanQuestions.length,
    });
  } catch (error) {
    console.error("Question upload error:", error);

    res.status(500).json({
      success: false,
      message: "Could not upload questions.",
    });
  }
});

/* =========================================
   21B. ADMIN: LIST & DELETE MCQ QUESTIONS
========================================= */

app.get("/api/admin/questions", checkAdmin, async function (req, res) {
  try {
    const questions = await Question.find().lean();

    res.json({
      success: true,
      total: questions.length,
      questions: questions,
    });
  } catch (error) {
    console.error("Admin question list error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to load MCQ questions.",
    });
  }
});

app.delete("/api/admin/questions/:id", checkAdmin, async function (req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid question ID.",
      });
    }

    const deleted = await Question.findByIdAndDelete(req.params.id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "MCQ question not found.",
      });
    }

    res.json({
      success: true,
      message: "MCQ question deleted successfully.",
    });
  } catch (error) {
    console.error("Delete single question error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to delete MCQ question.",
    });
  }
});

/* =========================================
   22. STUDENT: GET MCQ QUESTIONS
========================================= */

app.get("/api/quiz/questions", async function (req, res) {
  try {
    const questions = await Question.find()
      .select("question options imageUrl")
      .lean();

    res.json({
      success: true,
      questions: questions,
    });
  } catch (error) {
    console.error("Question loading error:", error);

    res.status(500).json({
      success: false,
      message: "Could not load questions.",
    });
  }
});

/* =========================================
   23. STUDENT: ANSWER REVIEW
========================================= */

app.get(
  "/api/quiz/results/:id/review",
  checkStudent,
  async function (req, res) {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid result ID.",
        });
      }

      const setting = await Setting.findOne();

      if (!setting || !setting.reviewEnabled) {
        return res.status(403).json({
          success: false,
          message: "Answer review is disabled.",
        });
      }

      const result = await Result.findOne({
        _id: req.params.id,
        rollNumber: req.student.rollNumber,
      }).lean();

      if (!result) {
        return res.status(404).json({
          success: false,
          message: "Result not found.",
        });
      }

      res.json({
        success: true,
        feedback: result.feedback,
      });
    } catch (error) {
      console.error("Answer review error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to load answer review.",
      });
    }
  },
);

/* =========================================
   24. ADMIN: CREATE CODING QUESTION
========================================= */

app.post("/api/admin/coding/questions", checkAdmin, async function (req, res) {
  try {
    const {
      title,
      description,
      allowedLanguages,
      difficulty,
      marks,
      timeLimit,
      sampleInput,
      sampleOutput,
      testCases,
    } = req.body;

    if (
      typeof title !== "string" ||
      !title.trim() ||
      typeof description !== "string" ||
      !description.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Title and description are required.",
      });
    }

    if (!Array.isArray(testCases) || testCases.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Add at least one test case.",
      });
    }

    const validLanguages = ["python", "c", "cpp", "java"];

    const languages = Array.isArray(allowedLanguages)
      ? [
          ...new Set(
            allowedLanguages.filter(function (language) {
              return validLanguages.includes(language);
            }),
          ),
        ]
      : [];

    if (languages.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Select at least one language.",
      });
    }

    const safeCases = [];

    for (let i = 0; i < testCases.length; i++) {
      const test = testCases[i];

      if (
        !test ||
        typeof test.input !== "string" ||
        typeof test.expectedOutput !== "string"
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid test case at position " + (i + 1) + ".",
        });
      }

      safeCases.push({
        input: test.input,
        expectedOutput: test.expectedOutput,
        isHidden: test.isHidden !== false,
      });
    }

    const questionMarks = Number(marks);
    const questionTime = Number(timeLimit);

    if (!Number.isFinite(questionMarks) || questionMarks < 1) {
      return res.status(400).json({
        success: false,
        message: "Marks must be at least 1.",
      });
    }

    if (!Number.isFinite(questionTime) || questionTime < 1) {
      return res.status(400).json({
        success: false,
        message: "Time limit must be at least 1 minute.",
      });
    }

    const newQuestion = await CodingQuestion.create({
      title: title.trim(),
      description: description.trim(),
      allowedLanguages: languages,
      difficulty: difficulty || "Easy",
      marks: questionMarks,
      timeLimit: questionTime,
      sampleInput: String(sampleInput || ""),
      sampleOutput: String(sampleOutput || ""),
      testCases: safeCases,
      isActive: true,
    });

    res.status(201).json({
      success: true,
      message: "Coding question created successfully.",
      question: {
        _id: newQuestion._id,
        title: newQuestion.title,
      },
    });
  } catch (error) {
    console.error("Create coding question error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to create coding question.",
    });
  }
});

/* =========================================
   25. ADMIN: LIST CODING QUESTIONS
========================================= */

app.get("/api/admin/coding/questions", checkAdmin, async function (req, res) {
  try {
    const questions = await CodingQuestion.find()
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      questions: questions,
    });
  } catch (error) {
    console.error("Admin coding question list error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to load coding questions.",
    });
  }
});

/* =========================================
   26. ADMIN: UPDATE CODING QUESTION
========================================= */

app.put(
  "/api/admin/coding/questions/:id",
  checkAdmin,
  async function (req, res) {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid question ID.",
        });
      }

      const {
        title,
        description,
        allowedLanguages,
        difficulty,
        marks,
        timeLimit,
        sampleInput,
        sampleOutput,
        testCases,
      } = req.body;

      const validLanguages = ["python", "c", "cpp", "java"];

      const languages = Array.isArray(allowedLanguages)
        ? [
            ...new Set(
              allowedLanguages.filter(function (language) {
                return validLanguages.includes(language);
              }),
            ),
          ]
        : [];

      if (
        typeof title !== "string" ||
        !title.trim() ||
        typeof description !== "string" ||
        !description.trim() ||
        languages.length === 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Enter the required question details.",
        });
      }

      if (!Array.isArray(testCases) || testCases.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Add at least one test case.",
        });
      }

      const safeCases = [];

      for (let i = 0; i < testCases.length; i++) {
        const test = testCases[i];

        if (
          !test ||
          typeof test.input !== "string" ||
          typeof test.expectedOutput !== "string"
        ) {
          return res.status(400).json({
            success: false,
            message: "Invalid test case at position " + (i + 1) + ".",
          });
        }

        safeCases.push({
          input: test.input,
          expectedOutput: test.expectedOutput,
          isHidden: test.isHidden !== false,
        });
      }

      const questionMarks = Number(marks);
      const questionTime = Number(timeLimit);

      if (!Number.isFinite(questionMarks) || questionMarks < 1) {
        return res.status(400).json({
          success: false,
          message: "Marks must be at least 1.",
        });
      }

      if (!Number.isFinite(questionTime) || questionTime < 1) {
        return res.status(400).json({
          success: false,
          message: "Time limit must be at least 1 minute.",
        });
      }

      const question = await CodingQuestion.findByIdAndUpdate(
        req.params.id,
        {
          title: title.trim(),
          description: description.trim(),
          allowedLanguages: languages,
          difficulty: difficulty || "Easy",
          marks: questionMarks,
          timeLimit: questionTime,
          sampleInput: String(sampleInput || ""),
          sampleOutput: String(sampleOutput || ""),
          testCases: safeCases,
        },
        {
          new: true,
          runValidators: true,
        },
      );

      if (!question) {
        return res.status(404).json({
          success: false,
          message: "Question not found.",
        });
      }

      res.json({
        success: true,
        message: "Coding question updated successfully.",
      });
    } catch (error) {
      console.error("Update coding question error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to update question.",
      });
    }
  },
);

/* =========================================
   27. ADMIN: DELETE CODING QUESTION
========================================= */

app.delete(
  "/api/admin/coding/questions/:id",
  checkAdmin,
  async function (req, res) {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid question ID.",
        });
      }

      const question = await CodingQuestion.findByIdAndDelete(req.params.id);

      if (!question) {
        return res.status(404).json({
          success: false,
          message: "Question not found.",
        });
      }

      res.json({
        success: true,
        message: "Coding question deleted successfully.",
      });
    } catch (error) {
      console.error("Delete coding question error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to delete question.",
      });
    }
  },
);

/* =========================================
   27B. ADMIN: TOGGLE & DELETE ALL CODING QUESTIONS
========================================= */

app.patch(
  "/api/admin/coding/questions/:id/toggle",
  checkAdmin,
  async function (req, res) {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid question ID.",
        });
      }

      const question = await CodingQuestion.findById(req.params.id);

      if (!question) {
        return res.status(404).json({
          success: false,
          message: "Coding question not found.",
        });
      }

      question.isActive = !question.isActive;
      await question.save();

      res.json({
        success: true,
        isActive: question.isActive,
        message: question.isActive
          ? "Coding question activated."
          : "Coding question deactivated.",
      });
    } catch (error) {
      console.error("Toggle coding question error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to update coding question status.",
      });
    }
  },
);

app.delete(
  "/api/admin/coding/questions",
  checkAdmin,
  async function (req, res) {
    try {
      const result = await CodingQuestion.deleteMany({});

      res.json({
        success: true,
        deletedCount: result.deletedCount,
        message: "All coding questions deleted successfully.",
      });
    } catch (error) {
      console.error("Delete all coding questions error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to delete coding questions.",
      });
    }
  },
);

/* =========================================
   28. STUDENT: GET CODING QUESTIONS
   Hidden test cases are not returned.
========================================= */


/* =========================================
   28. STUDENT: GET CODING QUESTIONS
   Public API - No student authorization
   Hidden test cases are not returned.
========================================= */

app.get("/api/coding/questions", async function (req, res) {
  try {
    const questions = await CodingQuestion.find({
      isActive: true,
    })
      .select(
        "title description allowedLanguages difficulty marks timeLimit sampleInput sampleOutput"
      )
      .sort({ createdAt: 1 })
      .lean();

    res.json({
      success: true,
      total: questions.length,
      questions: questions,
    });
  } catch (error) {
    console.error("Student coding question error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to load coding questions.",
    });
  }
});

/* =========================================
   29. STUDENT: RUN CODING PROGRAM
========================================= */


/* =========================================
   29. STUDENT: RUN CODING PROGRAM
   Runs visible test cases or custom input.
========================================= */

function normalizeCodingOutput(output) {
  return String(output || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim()
    .replace(/\s+/g, " ");
}

app.post("/api/coding/run", checkStudent, async function (req, res) {
  try {
    const language = String(req.body.language || "").toLowerCase();
    const code = req.body.code;
    const input = req.body.input === undefined ? "" : req.body.input;
    const questionId = req.body.questionId;

    if (!codingLanguages[language]) {
      return res.status(400).json({
        success: false,
        message: "Unsupported programming language."
      });
    }

    if (typeof code !== "string" || !code.trim() || code.length > 50000) {
      return res.status(400).json({
        success: false,
        message: "Enter valid code. Maximum size is 50 KB."
      });
    }

    if (!process.env.JOBE_API_KEY || !process.env.JOBE_API_URL) {
      return res.status(500).json({
        success: false,
        message: "Compiler configuration is missing."
      });
    }

    // If questionId is supplied, run visible test cases.
    if (questionId) {
      if (!mongoose.isValidObjectId(questionId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid coding question ID."
        });
      }

      const question = await CodingQuestion.findOne({
        _id: questionId,
        isActive: true
      }).lean();

      if (!question) {
        return res.status(404).json({
          success: false,
          message: "Coding question not found."
        });
      }

      if (!question.allowedLanguages.includes(language)) {
        return res.status(400).json({
          success: false,
          message: "This language is not allowed for this question."
        });
      }

      const visibleCases = (question.testCases || []).filter(function (test) {
        return test.isHidden === false;
      });

      // If there are no visible test cases, run custom input.
      if (visibleCases.length > 0) {
        const testResults = [];

        for (let i = 0; i < visibleCases.length; i++) {
          const test = visibleCases[i];

          const execution = await executeCodingTest(
            language,
            code,
            test.input || ""
          );

          const passed =
            execution.success &&
            normalizeCodingOutput(execution.output) ===
            normalizeCodingOutput(test.expectedOutput);

          testResults.push({
            caseNumber: i + 1,
            passed: passed,
            expectedOutput: test.expectedOutput || "",
            actualOutput: execution.output || "",
            error: execution.error || "",
            compileOutput: execution.compileOutput || ""
          });
        }

        const passedCases = testResults.filter(function (test) {
          return test.passed;
        }).length;

        res.json({
          success: true,
          mode: "testcases",
          totalCases: testResults.length,
          passedCases: passedCases,
          failedCases: testResults.length - passedCases,
          allPassed: passedCases === testResults.length,
          testResults: testResults
        });

        return;
      }
    }

    // Custom input execution.
    if (typeof input !== "string" || input.length > 10000) {
      return res.status(400).json({
        success: false,
        message: "Invalid input. Maximum size is 10 KB."
      });
    }

    const execution = await executeCodingTest(
      language,
      code,
      input
    );

    res.json({
      success: true,
      mode: "custom",
      outcome: execution.outcome,
      output: execution.output,
      error: execution.error,
      compileOutput: execution.compileOutput,
      completed: execution.success
    });

  } catch (error) {
    console.error("Coding compiler error:", error);

    res.status(500).json({
      success: false,
      message: error.message || "Unable to execute the program."
    });
  }
});


/* =========================================
   30. J O B E COMPILER HELPER
========================================= */


/* =========================================
   30. JOBE COMPILER HELPER
========================================= */

async function executeCodingTest(language, code, input) {
  const compilerResponse = await fetch(
    process.env.JOBE_API_URL.replace(/\/+$/, "") + "/runs",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": process.env.JOBE_API_KEY
      },

      body: JSON.stringify({
        run_spec: {
          language_id: codingLanguages[language],
          sourcecode: code,
          input: input || "",
          parameters: {
            cputime: 3
          }
        }
      }),

      signal: AbortSignal.timeout(15000)
    }
  );

  const result = await compilerResponse.json();

  if (!compilerResponse.ok) {
    console.error("Jobe error:", result);
    throw new Error("Compiler service request failed.");
  }

  return {
    success: Number(result.outcome) === 15,
    outcome: result.outcome,
    output: result.stdout || "",
    error: result.stderr || "",
    compileOutput: result.cmpinfo || ""
  };
}

/* =========================================
   31. STUDENT: SUBMIT CODING ANSWER
========================================= */


/* =========================================
   31. STUDENT: SUBMIT CODING ANSWER
   Evaluates visible + hidden test cases.
========================================= */


app.post("/api/coding/submit", checkStudent, async function (req, res) {
  try {
    const questionId = req.body.questionId;
    const selectedLanguage = String(req.body.language || "").toLowerCase();
    const code = req.body.code;

    if (!mongoose.isValidObjectId(questionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid question ID."
      });
    }

    if (!codingLanguages[selectedLanguage]) {
      return res.status(400).json({
        success: false,
        message: "Unsupported programming language."
      });
    }

    if (typeof code !== "string" || !code.trim() || code.length > 50000) {
      return res.status(400).json({
        success: false,
        message: "Enter valid code."
      });
    }

    if (!process.env.JOBE_API_KEY || !process.env.JOBE_API_URL) {
      return res.status(500).json({
        success: false,
        message: "Compiler configuration is missing."
      });
    }

    const question = await CodingQuestion.findOne({
      _id: questionId,
      isActive: true
    });

    if (!question) {
      return res.status(404).json({
        success: false,
        message: "Coding question not found."
      });
    }

    if (!question.allowedLanguages.includes(selectedLanguage)) {
      return res.status(400).json({
        success: false,
        message: "This language is not allowed for this question."
      });
    }

    if (!question.testCases || question.testCases.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No test cases are configured."
      });
    }

    // Evaluate all visible and hidden test cases
    let passedCases = 0;
    const testResults = [];

    for (let i = 0; i < question.testCases.length; i++) {

      const test = question.testCases[i];

      const execution = await executeCodingTest(
        selectedLanguage,
        code,
        test.input || ""
      );

      const passed =
        execution.success &&
        normalizeCodingOutput(execution.output) ===
        normalizeCodingOutput(test.expectedOutput);

      if (passed) {
        passedCases++;
      }

      testResults.push({
        caseNumber: i + 1,
        passed: passed,
        hidden: test.isHidden !== false
      });
    }

    // Calculate final score
    const totalCases = question.testCases.length;

    const score = Math.round(
      (passedCases / totalCases) * question.marks
    );

    let status = "Wrong Answer";

    if (passedCases === totalCases) {
      status = "Accepted";
    } else if (passedCases > 0) {
      status = "Partially Accepted";
    }

    // Get logged-in student details
    const studentRollNumber = String(
      req.student.rollNumber || "Unknown"
    ).trim().toUpperCase();

    const studentId = String(
      req.student.studentId ||
      req.student.id ||
      req.student._id ||
      ""
    );

    // Find and update the existing result.
    // If no result exists, create the first result.
    const savedResult = await CodingResult.findOneAndUpdate(
      {
        questionId: question._id,
        studentRollNumber: studentRollNumber
      },
      {
        $set: {
          studentId: studentId,
          language: selectedLanguage,
          sourceCode: code,
          score: score,
          totalMarks: question.marks,
          passedCases: passedCases,
          totalCases: totalCases,
          status: status,
          submittedAt: new Date()
        }
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true
      }
    );

    // Return the latest submission result
    return res.json({
      success: true,
      message: "Latest coding submission saved successfully.",
      resultId: savedResult._id,
      status: savedResult.status,
      score: savedResult.score,
      totalMarks: savedResult.totalMarks,
      passedCases: savedResult.passedCases,
      totalCases: savedResult.totalCases,
      testResults: testResults
    });

  } catch (error) {

    console.error("Coding submission error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Unable to evaluate coding submission."
    });
  }
});

/* =========================================
   32. ADMIN: CODING RESULTS Delete All
========================================= */

// DELETE ALL CODING RESULTS
app.delete("/api/admin/coding/results/delete-all", checkAdmin, async function (req, res) {
  try {

    const result = await CodingResult.deleteMany({});

    return res.json({
      success: true,
      message: "All coding results deleted successfully.",
      deletedCount: result.deletedCount
    });

  } catch (error) {

    console.error("Delete all coding results error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete coding results."
    });

  }
});



/* =========================================
   32. ADMIN: CODING RESULTS
========================================= */

app.get("/api/admin/coding/results", checkAdmin, async function (req, res) {
    try {

        const results = await CodingResult.find()
            .populate("questionId", "title marks")
            .sort({ submittedAt: -1 })
            .lean();

        const formattedResults = results.map(function (result) {

            return {
                ...result,

                // Marks
                score: Number(result.score) || 0,
                totalMarks: Number(result.totalMarks) || 0,

                // Test cases
                passedCases: Number(result.passedCases) || 0,
                totalCases: Number(result.totalCases) || 0,

                // Convenient display values
                marksDisplay:
                    (Number(result.score) || 0) +
                    " / " +
                    (Number(result.totalMarks) || 0),

                testCasesDisplay:
                    (Number(result.passedCases) || 0) +
                    " / " +
                    (Number(result.totalCases) || 0)
            };

        });

        res.json({
            success: true,
            results: formattedResults
        });

    } catch (error) {

        console.error("Coding results error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to load coding results."
        });

    }
});

/* =========================================
   32B. ADMIN: OVERALL COMBINED RESULTS
   Section 1 (MCQ) + Section 2 (Coding)
========================================= */

app.get("/api/admin/overall-results", checkAdmin, async function (req, res) {
  try {
    const [students, mcqResults, codingResults, activeCodingQuestions, mcqCount] =
      await Promise.all([
        Student.find().select("rollNumber email isActive").lean(),
        Result.find().sort({ createdAt: -1 }).lean(),
        CodingResult.find()
          .populate("questionId", "title marks difficulty")
          .sort({ submittedAt: -1 })
          .lean(),
        CodingQuestion.find({ isActive: true }).select("title marks").lean(),
        Question.countDocuments(),
      ]);

    const activeCodingMaxMarks = activeCodingQuestions.reduce(
      (sum, q) => sum + (Number(q.marks) || 0),
      0,
    );
    const activeCodingCount = activeCodingQuestions.length;

    const studentMap = new Map();

    function ensureStudentEntry(rawRoll, fallbackEmail = "") {
      const rollNumber = String(rawRoll || "UNKNOWN").trim().toUpperCase();
      if (!studentMap.has(rollNumber)) {
        studentMap.set(rollNumber, {
          rollNumber,
          email: fallbackEmail || "",
          mcqResultId: null,
          mcqScore: 0,
          mcqTotal: mcqCount,
          mcqPercentage: 0,
          mcqAttempted: false,
          emailStatus: "pending",
          mcqSubmittedAt: null,
          codingScore: 0,
          codingTotalMarks: activeCodingMaxMarks,
          codingPercentage: 0,
          codingAttemptedCount: 0,
          codingTotalQuestions: activeCodingCount,
          codingSubmissions: [],
          latestSubmittedAt: null,
        });
      }
      const entry = studentMap.get(rollNumber);
      if (!entry.email && fallbackEmail) {
        entry.email = fallbackEmail;
      }
      return entry;
    }

    for (const st of students) {
      ensureStudentEntry(st.rollNumber, st.email);
    }

    for (const r of mcqResults) {
      const entry = ensureStudentEntry(r.rollNumber || r.studentName, r.email);
      if (!entry.mcqAttempted) {
        entry.mcqResultId = r._id;
        entry.mcqScore = Number(r.score) || 0;
        entry.mcqTotal = Number(r.total) || mcqCount;
        entry.mcqPercentage = Number(r.percentage) || 0;
        entry.mcqAttempted = true;
        entry.emailStatus = r.emailStatus || "pending";
        entry.mcqSubmittedAt = r.createdAt || null;
        if (
          r.createdAt &&
          (!entry.latestSubmittedAt ||
            new Date(r.createdAt) > new Date(entry.latestSubmittedAt))
        ) {
          entry.latestSubmittedAt = r.createdAt;
        }
      }
    }

    const codingMarksSeenPerStudent = new Map();

    for (const cr of codingResults) {
      const entry = ensureStudentEntry(cr.studentRollNumber);
      const score = Number(cr.score) || 0;
      const totalMarks = Number(cr.totalMarks) || 0;
      entry.codingScore += score;
      entry.codingAttemptedCount += 1;

      const rollKey = entry.rollNumber;
      codingMarksSeenPerStudent.set(
        rollKey,
        (codingMarksSeenPerStudent.get(rollKey) || 0) + totalMarks,
      );

      entry.codingSubmissions.push({
        _id: cr._id,
        questionId: cr.questionId?._id || cr.questionId,
        questionTitle: cr.questionId?.title || "Deleted question",
        difficulty: cr.questionId?.difficulty || "",
        language: cr.language || "",
        score,
        totalMarks,
        passedCases: Number(cr.passedCases) || 0,
        totalCases: Number(cr.totalCases) || 0,
        status: cr.status || "Submitted",
        sourceCode: cr.sourceCode || "",
        submittedAt: cr.submittedAt || null,
      });

      if (
        cr.submittedAt &&
        (!entry.latestSubmittedAt ||
          new Date(cr.submittedAt) > new Date(entry.latestSubmittedAt))
      ) {
        entry.latestSubmittedAt = cr.submittedAt;
      }
    }

    const maxMcqTotal =
      mcqCount > 0
        ? mcqCount
        : mcqResults.reduce((max, r) => Math.max(max, Number(r.total) || 0), 0);

    const overallResults = [];
    let appearedCount = 0;
    let bothSectionsCount = 0;
    let totalPercentageSum = 0;

    for (const entry of studentMap.values()) {
      const seenCodingTotal =
        codingMarksSeenPerStudent.get(entry.rollNumber) || 0;
      const effectiveCodingTotal =
        activeCodingMaxMarks > 0
          ? Math.max(activeCodingMaxMarks, seenCodingTotal)
          : seenCodingTotal;
      const effectiveMcqTotal =
        entry.mcqAttempted && entry.mcqTotal > 0 ? entry.mcqTotal : maxMcqTotal;

      entry.mcqTotal = effectiveMcqTotal;
      entry.codingTotalMarks = effectiveCodingTotal;
      entry.codingPercentage =
        effectiveCodingTotal > 0
          ? Number(((entry.codingScore / effectiveCodingTotal) * 100).toFixed(2))
          : 0;

      const overallScore = entry.mcqScore + entry.codingScore;
      const overallTotal = effectiveMcqTotal + effectiveCodingTotal;
      const overallPercentage =
        overallTotal > 0
          ? Number(((overallScore / overallTotal) * 100).toFixed(2))
          : 0;

      const codingAttempted = entry.codingAttemptedCount > 0;
      let status = "Not Attempted";
      if (entry.mcqAttempted && codingAttempted) {
        status = "Completed";
      } else if (entry.mcqAttempted || codingAttempted) {
        status =
          maxMcqTotal > 0 && activeCodingMaxMarks > 0 ? "Partial" : "Completed";
      }

      if (entry.mcqAttempted || codingAttempted) {
        appearedCount += 1;
        totalPercentageSum += overallPercentage;
      }
      if (entry.mcqAttempted && codingAttempted) {
        bothSectionsCount += 1;
      }

      overallResults.push({
        ...entry,
        codingAttempted,
        overallScore,
        overallTotal,
        overallPercentage,
        status,
      });
    }

    overallResults.sort((a, b) => {
      if (b.overallPercentage !== a.overallPercentage) {
        return b.overallPercentage - a.overallPercentage;
      }
      return a.rollNumber.localeCompare(b.rollNumber);
    });

    res.json({
      success: true,
      summary: {
        totalStudents: overallResults.length,
        appearedCount,
        notAttemptedCount: overallResults.length - appearedCount,
        bothSectionsCount,
        avgOverallPercentage:
          appearedCount > 0
            ? Number((totalPercentageSum / appearedCount).toFixed(2))
            : 0,
        maxMcqTotal,
        maxCodingTotal: activeCodingMaxMarks,
        activeCodingCount,
      },
      results: overallResults,
    });
  } catch (error) {
    console.error("Overall results error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to load overall results.",
    });
  }
});


/* =========================================
   33. ADMIN: CODING DEBUG
========================================= */

/* =========================================
   34. ADMIN: DELETE ALL MCQ QUESTIONS
========================================= */

app.delete("/api/admin/questions", checkAdmin, async function (req, res) {
  try {
    const result = await Question.deleteMany({});

    res.json({
      success: true,
      message: "All questions deleted successfully.",
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    console.error("Delete questions error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to delete questions.",
    });
  }
});

/* =========================================
   35. STUDENT: SUBMIT MCQ QUIZ
========================================= */

app.post("/api/quiz/results", checkStudent, async function (req, res) {
  try {
    const answers = req.body?.answers;

    if (!Array.isArray(answers)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz answers.",
      });
    }

    const questions = await Question.find().lean();

    if (questions.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No quiz questions are available.",
      });
    }

    const answerMap = new Map();

    for (const item of answers) {
      if (
        !item ||
        typeof item.questionId !== "string" ||
        !mongoose.isValidObjectId(item.questionId) ||
        typeof item.answer !== "string"
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid answer data.",
        });
      }

      if (answerMap.has(item.questionId)) {
        return res.status(400).json({
          success: false,
          message: "Duplicate answer submitted.",
        });
      }

      answerMap.set(item.questionId, item.answer.trim().toUpperCase());
    }

    const questionIds = new Set(
      questions.map(function (question) {
        return question._id.toString();
      }),
    );

    for (const questionId of answerMap.keys()) {
      if (!questionIds.has(questionId)) {
        return res.status(400).json({
          success: false,
          message: "An answer refers to an invalid question.",
        });
      }
    }

    let score = 0;
    const feedback = [];

    for (const question of questions) {
      const questionId = question._id.toString();

      const selectedAnswer = answerMap.get(questionId) || "";

      const isCorrect =
        selectedAnswer !== "" && selectedAnswer === question.answer;

      if (isCorrect) {
        score++;
      }

      feedback.push({
        question: question.question,
        options: question.options,
        selectedAnswer: selectedAnswer,
        correctAnswer: question.answer,
        isCorrect: isCorrect,
        imageUrl: question.imageUrl || "",
      });
    }

    const total = questions.length;

    const percentage = Number(((score / total) * 100).toFixed(2));

    const rollNumber = req.student.rollNumber;

    const student = await Student.findById(req.student.studentId);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student account not found.",
      });
    }

    const result = await Result.create({
      emailStatus: "pending",
      rollNumber: rollNumber,
      studentName: rollNumber,
      email: student.email,
      score: score,
      total: total,
      percentage: percentage,
      feedback: feedback,
    });

    res.status(201).json({
      success: true,
      message: "Quiz result saved successfully.",
      resultId: result._id,
      rollNumber: rollNumber,
      score: score,
      total: total,
      percentage: percentage,
    });
  } catch (error) {
    console.error("Submit result error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to submit quiz result.",
    });
  }
});

/* =========================================
   36. ADMIN: SEND INDIVIDUAL RESULT EMAIL
========================================= */

app.post(
  "/api/admin/results/:id/send-email",
  checkAdmin,
  async function (req, res) {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid result ID.",
        });
      }

      const result = await Result.findById(req.params.id);

      if (!result) {
        return res.status(404).json({
          success: false,
          message: "Result not found.",
        });
      }

      if (!result.email || !result.email.includes("@")) {
        return res.status(400).json({
          success: false,
          message: "Student email not found.",
        });
      }

      if (result.emailStatus === "sent") {
        return res.status(400).json({
          success: false,
          message: "Email already sent.",
        });
      }

      if (result.emailStatus === "sending") {
        return res.status(409).json({
          success: false,
          message: "Email is already sending.",
        });
      }

      result.emailStatus = "sending";
      await result.save();

      try {
        await sendQuizResult(
          result.email,
          result.studentName,
          result.rollNumber,
          result.score,
          result.total,
          result.percentage,
        );

        result.emailStatus = "sent";
        result.emailSentAt = new Date();
        result.emailError = "";

        await result.save();

        res.json({
          success: true,
          message: "Email sent successfully.",
        });
      } catch (error) {
        result.emailStatus = "failed";
        result.emailError = error.message;

        await result.save();

        res.status(500).json({
          success: false,
          message: error.message,
        });
      }
    } catch (error) {
      console.error("Individual email error:", error);

      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  },
);

/* =========================================
   37. ADMIN: SEND ALL RESULT EMAILS
========================================= */

app.post(
  "/api/admin/results/send-all-emails",
  checkAdmin,
  async function (req, res) {
    try {
      const results = await Result.find({
        emailStatus: {
          $nin: ["sent", "sending"],
        },
      });

      let sent = 0;
      let failed = 0;
      let skipped = 0;

      for (const result of results) {
        if (!result.email || !result.email.includes("@")) {
          skipped++;
          continue;
        }

        result.emailStatus = "sending";
        await result.save();

        try {
          await sendQuizResult(
            result.email,
            result.studentName,
            result.rollNumber,
            result.score,
            result.total,
            result.percentage,
          );

          result.emailStatus = "sent";
          result.emailSentAt = new Date();
          result.emailError = "";

          await result.save();

          sent++;
        } catch (error) {
          result.emailStatus = "failed";
          result.emailError = error.message;

          await result.save();

          failed++;
        }
      }

      res.json({
        success: true,
        sent: sent,
        failed: failed,
        skipped: skipped,
        totalProcessed: results.length,
      });
    } catch (error) {
      console.error("Bulk email error:", error);

      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  },
);

/* =========================================
   38. ADMIN: GET STUDENT RESULTS
========================================= */

app.get("/api/admin/results", checkAdmin, async function (req, res) {
  try {
    const results = await Result.find().sort({ createdAt: -1 }).lean();

    res.json(results);
  } catch (error) {
    console.error("Fetch results error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch results.",
    });
  }
});

/* =========================================
   39. ADMIN: DELETE ALL RESULTS
========================================= */

app.delete("/api/admin/results", checkAdmin, async function (req, res) {
  try {
    const result = await Result.deleteMany({});

    res.json({
      success: true,
      message: "All student results deleted successfully.",
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    console.error("Delete results error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to delete student results.",
    });
  }
});

/* =========================================
   40. ADMIN: GET REVIEW SETTING
========================================= */

app.get("/api/admin/review-setting", checkAdmin, async function (req, res) {
  try {
    let setting = await Setting.findOne();

    if (!setting) {
      setting = await Setting.create({
        reviewEnabled: false,
      });
    }

    res.json({
      success: true,
      reviewEnabled: setting.reviewEnabled,
    });
  } catch (error) {
    console.error("Get review setting error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to get review setting.",
    });
  }
});

/* =========================================
   41. ADMIN: UPDATE REVIEW SETTING
========================================= */

app.post("/api/admin/review-setting", checkAdmin, async function (req, res) {
  try {
    let setting = await Setting.findOne();

    if (!setting) {
      setting = new Setting();
    }

    setting.reviewEnabled = req.body.reviewEnabled === true;

    await setting.save();

    res.json({
      success: true,
      reviewEnabled: setting.reviewEnabled,
      message: setting.reviewEnabled
        ? "Student review enabled successfully."
        : "Student review disabled successfully.",
    });
  } catch (error) {
    console.error("Update review setting error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to update review setting.",
    });
  }
});

/* =========================================
   42. STUDENT: CHECK REVIEW PERMISSION
========================================= */

app.get("/api/quiz/review-setting", async function (req, res) {
  try {
    const setting = await Setting.findOne();

    res.json({
      success: true,
      reviewEnabled: setting ? setting.reviewEnabled : false,
    });
  } catch (error) {
    console.error("Student review setting error:", error);

    res.status(500).json({
      success: false,
      reviewEnabled: false,
    });
  }
});

/* =========================================
   43. HEALTH CHECK
========================================= */

app.get("/api/health", function (req, res) {
  res.json({
    success: true,
    message: "Quiz server is running.",
  });
});

/* =========================================
   44. INVALID API ROUTES
   Keep this AFTER all API routes.
========================================= */

app.use("/api", function (req, res) {
  res.status(404).json({
    success: false,
    message: "API route not found: " + req.method + " " + req.originalUrl,
  });
});

/* =========================================
   45. ERROR HANDLER
   Keep this AFTER the 404 handler.
========================================= */

app.use(function (error, req, res, next) {
  console.error("Server error:", error.message);

  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({
      success: false,
      message:
        "Invalid or empty JSON body. Select Body → raw → JSON in Postman.",
    });
  }

  res.status(500).json({
    success: false,
    message: "An unexpected server error occurred.",
  });
});

/* =========================================
   46. CONNECT MONGODB AND START SERVER
========================================= */

async function startServer() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing from .env.");
    }

    console.log("Connecting to MongoDB...");

    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB connected successfully.");
    console.log("Database:", mongoose.connection.name);

    const PORT = process.env.PORT || 3001;

    app.listen(PORT, function () {
      console.log("=================================");
      console.log("Testzen Server Started");
      console.log("Server: http://localhost:" + PORT);
      console.log("Quiz page: http://localhost:" + PORT);
      console.log("React Admin: http://localhost:" + PORT + "/2026admin");
      console.log("Old Admin: http://localhost:" + PORT + "/import.html");
      console.log("=================================");
    });
  } catch (error) {
    console.error("Server startup error:", error);
    process.exit(1);
  }
}

startServer();
