import { S as __classPrivateFieldSet, _ as AnthropicError, a as AsyncQueue, b as isAbortError, c as isStatus, d as withDeadline, f as promiseWithResolvers, g as APIError, h as iterBody, i as ToolError, l as linkAbort, m as loggerFor, n as MIN_MEMORY_SYNC_INTERVAL_MS, o as checkJSON, p as uuid4, r as checkMemorySyncInterval, s as is4xx, t as DEFAULT_MEMORY_SYNC_INTERVAL_MS, u as settledOrAborted, v as ConflictError, x as __classPrivateFieldGet, y as castToError } from "../main.js";
import { a as fs, c as stream, d as zlib, i as events, l as util, n as child_process, o as os, path, r as crypto, s as readline, t as buffer, u as worker_threads } from "./node-Dyeu8Sz9.js";
import { Root, SecureFSError, SubprocessPath, TrustedPath, insideAny, resolveTrusted, t as foldName } from "./node-C3-Tn7RI.js";
// node_modules/@anthropic-ai/sdk/helpers/beta/json-schema.mjs
/**
* Creates a Tool with a provided JSON schema that can be passed
* to the `.toolRunner()` method. The schema is used to automatically validate
* the input arguments for the tool.
*
* Every other field of the tool definition, such as `strict` or `cache_control`,
* can be passed too and is sent to the API as given.
*/
function betaTool(options) {
	const { name, inputSchema, description, run, ...extraProps } = options;
	if (inputSchema.type !== "object") throw new Error(`JSON schema for tool "${name}" must be an object, but got ${inputSchema.type}`);
	return {
		...extraProps,
		type: "custom",
		name,
		input_schema: inputSchema,
		description,
		run,
		parse: (content) => content
	};
}
// node_modules/@anthropic-ai/sdk/internal/secure-process/node.mjs
/**
* The one way to start a process and to signal one. There is no shell, no bare program name, no inherited environment
* and no call without a time limit and a cap on the output.
* POSIX only: on Windows every start is refused.
*/
var _Program_parts;
var _Programs_instances;
var _Programs_notInside;
var _Programs_untrusted;
var _Args_list;
var _Session_instances;
var _Session_name;
var _Session_child;
var _Session_closed;
var _Session_waiting;
var _Session_turn;
var _Session_exchange;
var _Session_stop;
var _Child_instances;
var _Child_end;
var _Child_stopping;
var _Child_isSession;
var _Child_watchdog;
var _Child_found;
var _Child_fail;
var _Child_finish;
var _Child_destroyPipes;
var _Child_stopTree;
var _Child_left;
var _Head_chunks;
var _Head_room;
var _Answer_marker;
var _Answer_held;
var MESSAGES = {
	"invalid-argument": "not an argument this module accepts",
	"cannot-start": "could not be started",
	"timed-out": "ran longer than its time limit",
	aborted: "was aborted",
	"unexpected-exit": "ended with an exit code that is not expected",
	killed: "was ended by a signal",
	closed: "is not running any more"
};
var SecureProcessError = /* @__PURE__ */ (() => {
	class SecureProcessError extends Error {
		/** program: the file name only. Empty in args. */
		constructor(code, program, facts = {}) {
			super((program === "" ? "" : program + " ") + MESSAGES[code] + (facts.fact === void 0 ? "" : " (" + facts.fact + ")") + (facts.detail ? ": " + facts.detail : ""), facts.cause === void 0 ? void 0 : { cause: facts.cause });
			this.name = "SecureProcessError";
			this.code = code;
			this.exitCode = typeof facts.fact === "number" ? facts.fact : void 0;
			this.stderr = facts.stderr ?? "";
			this.output = facts.output ?? "";
		}
	}
	return SecureProcessError;
})();
var Program = /* @__PURE__ */ (() => {
	/** A program file to run. Only Programs makes one. */
	class Program {
		constructor(parts) {
			_Program_parts.set(this, void 0);
			__classPrivateFieldSet(this, _Program_parts, parts, "f");
		}
		get parts() {
			return __classPrivateFieldGet(this, _Program_parts, "f");
		}
	}
	_Program_parts = /* @__PURE__ */ new WeakMap();
	return Program;
})();
/** Makes every Program, none from a directory that untrusted parties can write. It looks at no "#!" line and no cwd. */
var Programs = /* @__PURE__ */ (() => {
	/** Makes every Program, none from a directory that untrusted parties can write. It looks at no "#!" line and no cwd. */
	class Programs {
		constructor(dirs) {
			_Programs_instances.add(this);
			_Programs_notInside.set(this, void 0);
			__classPrivateFieldSet(this, _Programs_notInside, dirs, "f");
		}
		/** dirs: what untrusted parties can write, such as the workdir. */
		static notInside(dirs) {
			return new Programs(dirs);
		}
		/** A fixed absolute path, such as /bin/bash. It must not lead into a notInside directory or through a link in one. */
		async at(path$1) {
			const name = path.basename(path$1);
			if (!path$1.startsWith("/")) throw invalid("the program is not an absolute path", name);
			const untrusted = await __classPrivateFieldGet(this, _Programs_instances, "m", _Programs_untrusted).call(this, name);
			const places = await placesOf(path$1).catch((e) => {
				throw cannotStart(name, { errno: errnoOf(e) });
			});
			if (untrusted(places)) throw invalid("the program is inside a notInside directory, or a link on the way to it is", name);
			return new Program({
				file: places[0],
				argv0: path$1,
				name
			});
		}
		/** The first program of that name on the host PATH, or undefined. What at would refuse is passed over. */
		async find(name) {
			const untrusted = await __classPrivateFieldGet(this, _Programs_instances, "m", _Programs_untrusted).call(this, name);
			for (const dir of keptEntries("PATH", process.env["PATH"] ?? "")) {
				const places = await placesOf(dir + "/" + name).catch(() => void 0);
				if (places !== void 0 && !untrusted(places) && await isExecutableFile(places[0])) return new Program({
					file: places[0],
					argv0: name,
					name
				});
			}
		}
	}
	_Programs_notInside = /* @__PURE__ */ new WeakMap(), _Programs_instances = /* @__PURE__ */ new WeakSet(), _Programs_untrusted = async function _Programs_untrusted(name) {
		const inside = await insideAny(__classPrivateFieldGet(this, _Programs_notInside, "f")).catch(() => {
			throw invalid("a notInside directory could not be resolved", name);
		});
		return (places) => places.some(inside);
	};
	return Programs;
})();
var Args = /* @__PURE__ */ (() => {
	/** An argument list that only the args tag can build. */
	class Args {
		constructor(list) {
			_Args_list.set(this, void 0);
			__classPrivateFieldSet(this, _Args_list, list, "f");
		}
		get list() {
			return __classPrivateFieldGet(this, _Args_list, "f");
		}
	}
	_Args_list = /* @__PURE__ */ new WeakMap();
	return Args;
})();
/**
* A template tag. The literal text is split on whitespace and trusted. Each value is one argument and meets no shell.
* A value that starts with '-' is refused unless literal text is attached in front of it: --regexp=${pattern}.
*/
function args(strings, ...values) {
	const list = [];
	strings.forEach((literal, i) => {
		const words = literal.split(/[ \t\n\v\f\r]+/);
		if (i > 0 && (words.shift() !== "" || words.length === 0 && i < values.length)) throw invalid("value " + i + " must be followed by whitespace");
		const prefix = i < values.length ? words.pop() : "";
		list.push(...words.filter((word) => word !== ""));
		if (i === values.length) return;
		const value = values[i];
		const position = "value " + (i + 1);
		const text = value instanceof TrustedPath || value instanceof SubprocessPath ? value.value : value;
		if (typeof text !== "string") throw invalid(position + " is not a string, a TrustedPath or a SubprocessPath");
		if (text.includes("\0")) throw invalid(position + " contains a NUL");
		if (/\p{Cs}/u.test(text)) throw invalid(position + " is not Unicode text");
		if (/^-+$/.test(prefix)) throw invalid(position + " would name the option itself");
		if (prefix === "" && text.startsWith("-")) throw invalid(position + " starts with '-'. Attach it to literal text, as in --option=${value} or ./${value}");
		list.push(prefix + text);
	});
	return new Args(list);
}
/** Starts the program with an empty stdin, a short list of variables and a fixed PATH, and waits for its end. */
async function run(program, args, options) {
	const name = program.parts.name;
	checkTimeout(options.timeoutMs, name);
	checkMaxBytes(options.maxBytes, name);
	if (options.signal?.aborted) throw new SecureProcessError("aborted", name, { cause: options.signal.reason });
	const child = new Child(program.parts, args, {
		env: minimalEnv(),
		cwd: options.cwd,
		isSession: false
	});
	const stdout = new Head(options.maxBytes);
	const stderr = new Head(STDERR_MAX_BYTES);
	let stopped;
	const stop = (why) => {
		stopped ?? (stopped = why);
		child.stop();
	};
	const unlimit = limits(options, stop);
	child.proc?.stdout?.on("data", (chunk) => {
		stdout.add(chunk);
		if (stdout.overflowed) stop("full");
	});
	child.proc?.stderr?.on("data", (chunk) => stderr.add(chunk));
	const ending = await child.ended;
	unlimit();
	const facts = { stderr: stderr.text() };
	if ("errno" in ending) throw cannotStart(name, ending);
	if (stopped === "aborted") throw new SecureProcessError("aborted", name, {
		...facts,
		cause: options.signal?.reason
	});
	if (stopped === "timed-out") throw new SecureProcessError("timed-out", name, {
		...facts,
		output: stdout.text()
	});
	if (stopped === "full") return {
		exit: "truncated",
		head: stdout.text()
	};
	if (ending.code === null) throw new SecureProcessError("killed", name, {
		...facts,
		fact: ending.signal ?? "unknown"
	});
	if (!Object.hasOwn(options.exits, ending.code)) throw new SecureProcessError("unexpected-exit", name, {
		...facts,
		fact: ending.code
	});
	return {
		exit: options.exits[ending.code],
		stdout: stdout.text()
	};
}
/** A program that stays, such as a shell, and answers one exchange after the other. */
var Session = /* @__PURE__ */ (() => {
	/** A program that stays, such as a shell, and answers one exchange after the other. */
	class Session {
		constructor(program, args, options) {
			_Session_instances.add(this);
			_Session_name.set(this, void 0);
			_Session_child.set(this, void 0);
			_Session_closed.set(this, false);
			_Session_waiting.set(this, void 0);
			_Session_turn.set(this, Promise.resolve());
			__classPrivateFieldSet(this, _Session_name, program.parts.name, "f");
			const child = new Child(program.parts, args, {
				env: sessionEnv(options.env),
				cwd: options.cwd,
				isSession: true
			});
			__classPrivateFieldSet(this, _Session_child, child, "f");
			for (const name of ["stdout", "stderr"]) child.proc?.[name]?.on("data", (chunk) => {
				const waiting = __classPrivateFieldGet(this, _Session_waiting, "f");
				waiting?.[name].add(chunk);
				if (waiting?.stdout.rest !== void 0 && waiting.stderr.rest !== void 0) waiting.resolve();
			});
			child.ended.then((ending) => {
				const fact = "errno" in ending ? ending.errno : ending.code ?? ending.signal ?? "unknown";
				return __classPrivateFieldGet(this, _Session_instances, "m", _Session_stop).call(this, typeof fact === "number" ? "unexpected-exit" : "killed", { fact });
			});
		}
		/** Rejects if the child cannot be started. */
		static async start(program, args, options) {
			const session = new Session(program, args, options);
			if (__classPrivateFieldGet(session, _Session_child, "f").proc?.pid === void 0) {
				const ending = await __classPrivateFieldGet(session, _Session_child, "f").ended;
				if ("errno" in ending) throw cannotStart(__classPrivateFieldGet(session, _Session_name, "f"), ending);
			}
			return session;
		}
		/** True from a time limit, an abort, close() or the exit of the child on. */
		get closed() {
			return __classPrivateFieldGet(this, _Session_closed, "f") || __classPrivateFieldGet(this, _Session_child, "f").exited;
		}
		/**
		* Writes what input returns, then reads stdout and stderr, each up to the marker and the end of its line.
		* Calls run one at a time. A time limit, an abort or the end of the child closes the session.
		*/
		exchange(input, options) {
			const answer = __classPrivateFieldGet(this, _Session_turn, "f").then(() => __classPrivateFieldGet(this, _Session_instances, "m", _Session_exchange).call(this, input, options));
			__classPrivateFieldSet(this, _Session_turn, answer.then(() => {}).catch(() => {}), "f");
			return answer;
		}
		/** Stops the child and what it started, any number of times. Settles once they are gone, and never rejects. */
		close() {
			return __classPrivateFieldGet(this, _Session_instances, "m", _Session_stop).call(this, "closed");
		}
	}
	_Session_name = /* @__PURE__ */ new WeakMap(), _Session_child = /* @__PURE__ */ new WeakMap(), _Session_closed = /* @__PURE__ */ new WeakMap(), _Session_waiting = /* @__PURE__ */ new WeakMap(), _Session_turn = /* @__PURE__ */ new WeakMap(), _Session_instances = /* @__PURE__ */ new WeakSet(), _Session_exchange = async function _Session_exchange(input, options) {
		checkTimeout(options.timeoutMs, __classPrivateFieldGet(this, _Session_name, "f"));
		checkMaxBytes(options.maxBytes, __classPrivateFieldGet(this, _Session_name, "f"));
		if (options.signal?.aborted) throw new SecureProcessError("aborted", __classPrivateFieldGet(this, _Session_name, "f"), { cause: options.signal.reason });
		const marker = "end-" + crypto.randomBytes(16).toString("hex");
		const text = input(marker);
		if (/\p{Cs}/u.test(text)) throw invalid("input is not Unicode text", __classPrivateFieldGet(this, _Session_name, "f"));
		if (this.closed) {
			await __classPrivateFieldGet(this, _Session_instances, "m", _Session_stop).call(this, "closed");
			throw new SecureProcessError("closed", __classPrivateFieldGet(this, _Session_name, "f"));
		}
		const stdout = new Answer(marker, options.maxBytes);
		const stderr = new Answer(marker, options.maxBytes);
		let unlimit = () => {};
		try {
			await new Promise((resolve, reject) => {
				__classPrivateFieldSet(this, _Session_waiting, {
					stdout,
					stderr,
					resolve,
					reject
				}, "f");
				unlimit = limits(options, (why) => void __classPrivateFieldGet(this, _Session_instances, "m", _Session_stop).call(this, why, { cause: options.signal?.reason }));
				__classPrivateFieldGet(this, _Session_child, "f").proc.stdin.write(text);
			});
		} finally {
			unlimit();
			__classPrivateFieldSet(this, _Session_waiting, void 0, "f");
		}
		const rest = stdout.rest;
		return stdout.output.overflowed || stderr.output.overflowed ? {
			stdoutHead: stdout.text(),
			stderrHead: stderr.text(),
			rest,
			truncated: true
		} : {
			stdout: stdout.text(),
			stderr: stderr.text(),
			rest,
			truncated: false
		};
	}, _Session_stop = function _Session_stop(why, facts = {}) {
		const gone = __classPrivateFieldGet(this, _Session_child, "f").ended.then(() => {});
		if (__classPrivateFieldGet(this, _Session_closed, "f")) return gone;
		__classPrivateFieldSet(this, _Session_closed, true, "f");
		__classPrivateFieldGet(this, _Session_child, "f").stop();
		const waiting = __classPrivateFieldGet(this, _Session_waiting, "f");
		__classPrivateFieldSet(this, _Session_waiting, void 0, "f");
		if (waiting) {
			const texts = {
				output: waiting.stdout.text(),
				stderr: waiting.stderr.text()
			};
			const failure = new SecureProcessError(why, __classPrivateFieldGet(this, _Session_name, "f"), {
				...facts,
				...texts
			});
			gone.then(() => waiting.reject(failure));
		}
		return gone;
	};
	return Session;
})();
var live = /* @__PURE__ */ new Set();
var stopAll = () => {
	sweep([...live], LINUX ? procTable : () => []);
};
/**
* A listing misses what starts while it is made. So on Linux another one follows until it adds nothing, because a
* process that got SIGKILL starts no more.
*/
function sweep(children, list) {
	const end = performance.now() + REAP_MS;
	let more = true;
	while (more) {
		const table = list();
		more = children.map((child) => child.sweep(table)).includes(true) && LINUX && performance.now() < end;
	}
}
var Child = /* @__PURE__ */ (() => {
	/** One spawned process and what it started. */
	class Child {
		constructor(program, args, options) {
			_Child_instances.add(this);
			/** True from the moment the child itself is gone, even if something else still holds its pipes. */
			this.exited = false;
			_Child_end.set(this, void 0);
			_Child_stopping.set(this, void 0);
			_Child_isSession.set(this, void 0);
			/** Kills the group once this process is gone. */
			_Child_watchdog.set(this, void 0);
			/** What the sweep signaled, by pid. */
			_Child_found.set(this, /* @__PURE__ */ new Map());
			this.ended = new Promise((resolve) => __classPrivateFieldSet(this, _Child_end, resolve, "f"));
			__classPrivateFieldSet(this, _Child_isSession, options.isSession, "f");
			if (process.platform === "win32") {
				this.exited = true;
				__classPrivateFieldGet(this, _Child_end, "f").call(this, {
					errno: void 0,
					detail: "Windows is not supported"
				});
				return;
			}
			const cwd = options.cwd.value;
			try {
				this.proc = child_process.spawn(program.file, [...args.list], {
					argv0: program.argv0,
					cwd,
					env: options.env,
					detached: true,
					stdio: [
						options.isSession ? "pipe" : "ignore",
						"pipe",
						"pipe"
					],
					shell: false
				});
			} catch (e) {
				__classPrivateFieldGet(this, _Child_instances, "m", _Child_fail).call(this, errnoOf(e), cwd);
				return;
			}
			const proc = this.proc;
			proc.once("error", (e) => __classPrivateFieldGet(this, _Child_instances, "m", _Child_fail).call(this, errnoOf(e), cwd));
			if (proc.pid === void 0) return;
			for (const pipe of proc.stdio) pipe?.on("error", () => {});
			if (live.size === 0) process.on("exit", stopAll);
			live.add(this);
			proc.once("exit", (code, signal) => {
				this.exited = true;
				const drain = setTimeout(() => __classPrivateFieldGet(this, _Child_instances, "m", _Child_destroyPipes).call(this), DRAIN_MS);
				const read = new Promise((resolve) => proc.once("close", resolve));
				Promise.all([read, __classPrivateFieldGet(this, _Child_instances, "m", _Child_stopTree).call(this)]).then(() => {
					clearTimeout(drain);
					__classPrivateFieldGet(this, _Child_instances, "m", _Child_finish).call(this, {
						code,
						signal
					});
				});
			});
			try {
				__classPrivateFieldSet(this, _Child_watchdog, child_process.spawn("/bin/sh", [
					"-c",
					"read _; kill -KILL -$0",
					String(proc.pid)
				], {
					cwd: "/",
					env: {},
					detached: true,
					stdio: [
						"pipe",
						"ignore",
						"ignore"
					]
				}), "f");
				__classPrivateFieldGet(this, _Child_watchdog, "f").on("error", () => {});
			} catch {}
		}
		/** Stops the child and what it started, any number of times. */
		stop() {
			if (this.proc?.pid !== void 0) __classPrivateFieldGet(this, _Child_instances, "m", _Child_stopTree).call(this).then(() => __classPrivateFieldGet(this, _Child_instances, "m", _Child_destroyPipes).call(this));
		}
		/**
		* Sends SIGKILL to the group and to every process in the table that descends from the leader or (Linux) is in its
		* session. For a Session, returns whether one of them is new.
		*/
		sweep(table) {
			const leader = this.proc.pid;
			const ours = !this.exited || !send(leader, 0);
			const found = /* @__PURE__ */ new Map();
			for (let before = -1; before !== found.size;) {
				before = found.size;
				for (const proc of table) if (found.has(proc.ppid) || ours && (proc.ppid === leader || proc.session === leader)) found.set(proc.pid, proc);
			}
			const before = __classPrivateFieldGet(this, _Child_found, "f");
			__classPrivateFieldSet(this, _Child_found, new Map([...before, ...found]), "f");
			const sent = (ours ? [-leader, ...found.keys()] : []).filter((pid) => send(pid, "SIGKILL") || !send(pid, 0));
			return __classPrivateFieldGet(this, _Child_isSession, "f") && sent.some((pid) => found.has(pid) && !before.has(pid));
		}
	}
	_Child_end = /* @__PURE__ */ new WeakMap(), _Child_stopping = /* @__PURE__ */ new WeakMap(), _Child_isSession = /* @__PURE__ */ new WeakMap(), _Child_watchdog = /* @__PURE__ */ new WeakMap(), _Child_found = /* @__PURE__ */ new WeakMap(), _Child_instances = /* @__PURE__ */ new WeakSet(), _Child_fail = function _Child_fail(errno, cwd) {
		this.exited = true;
		let isDir = false;
		try {
			isDir = fs.statSync(cwd).isDirectory();
		} catch {}
		__classPrivateFieldGet(this, _Child_end, "f").call(this, isDir ? { errno } : {
			errno,
			detail: "the working directory is missing"
		});
	}, _Child_finish = function _Child_finish(ending) {
		live.delete(this);
		if (live.size === 0) process.off("exit", stopAll);
		__classPrivateFieldGet(this, _Child_watchdog, "f")?.kill("SIGKILL");
		__classPrivateFieldGet(this, _Child_end, "f").call(this, ending);
	}, _Child_destroyPipes = function _Child_destroyPipes() {
		for (const pipe of this.proc?.stdio ?? []) pipe?.destroy();
	}, _Child_stopTree = function _Child_stopTree() {
		return __classPrivateFieldSet(this, _Child_stopping, __classPrivateFieldGet(this, _Child_stopping, "f") ?? (async () => {
			const listed = __classPrivateFieldGet(this, _Child_isSession, "f") && (LINUX || !this.exited);
			const table = listed && !LINUX ? await psTable() : [];
			sweep([this], listed && LINUX ? procTable : () => table);
			const end = performance.now() + REAP_MS;
			while (__classPrivateFieldGet(this, _Child_instances, "m", _Child_left).call(this) && performance.now() < end) await new Promise((resolve) => setTimeout(resolve, POLL_MS));
			if (!this.exited) __classPrivateFieldGet(this, _Child_instances, "m", _Child_finish).call(this, {
				code: null,
				signal: null
			});
		})(), "f");
	}, _Child_left = function _Child_left() {
		const runs = ({ pid, start }) => {
			const proc = LINUX ? readProc(pid) : void 0;
			return LINUX ? proc?.start === start && !proc.over : send(pid, 0);
		};
		return !this.exited || [...__classPrivateFieldGet(this, _Child_found, "f").values()].some(runs) || !LINUX && send(-this.proc.pid, 0);
	};
	return Child;
})();
function readProc(pid) {
	try {
		const stat = fs.readFileSync("/proc/" + pid + "/stat", "latin1");
		const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
		return {
			pid: Number(pid),
			ppid: Number(fields[1]),
			session: Number(fields[3]),
			start: fields[19],
			over: fields[0] === "Z" || fields[0] === "X"
		};
	} catch {
		return;
	}
}
/** Linux. Starts no process and does not wait, so the exit hook can use it too. */
function procTable() {
	try {
		if (fs.readlinkSync("/proc/self") !== String(process.pid)) return [];
		return fs.readdirSync("/proc").flatMap((name) => /^\d+$/.test(name) ? readProc(name) ?? [] : []);
	} catch {
		return [];
	}
}
/** Elsewhere. Some ps read "pid=,ppid=" as one column with a heading, so each has its own -o. */
function psTable() {
	return new Promise((resolve) => {
		const options = {
			cwd: "/",
			env: {
				LC_ALL: "C",
				TZ: "UTC"
			},
			timeout: PS_MS,
			killSignal: "SIGKILL"
		};
		child_process.execFile("/bin/ps", [
			"-A",
			"-o",
			"pid=",
			"-o",
			"ppid=",
			"-o",
			"lstart="
		], options, (_error, stdout) => resolve([...stdout.matchAll(/^\s*(\d+)\s+(\d+)\s+(.+)$/gm)].map(([, pid, ppid, start]) => ({
			pid: Number(pid),
			ppid: Number(ppid),
			session: -1,
			start,
			over: false
		}))));
	}).catch(() => []);
}
/** False: it did not get the signal. With 0, which only asks: nobody is there. */
function send(pid, signal) {
	if (!(Math.abs(pid) > 1)) return false;
	try {
		return process.kill(pid, signal);
	} catch (e) {
		return signal === 0 && errnoOf(e) === "EPERM";
	}
}
var firstVars = () => ({
	PATH: FALLBACK_PATH,
	NODE_V8_COVERAGE: void 0
});
/** A short allow-list and a fixed PATH. No HOME. */
function minimalEnv() {
	const vars = firstVars();
	for (const name of [
		"LANG",
		"LC_ALL",
		"LC_CTYPE",
		"TZ",
		"TMPDIR"
	]) vars[name] = process.env[name];
	return vars;
}
function sessionEnv(env) {
	for (const [name, value] of Object.entries(env.kind === "exactly" ? env.vars : env.add ?? {})) if (/^$|[=\0]/.test(name) || value.includes("\0")) throw invalid("a variable has an empty name, '=' or a NUL in its name, or a NUL in its value");
	const given = env.kind === "exactly" ? env.vars : {
		...Object.fromEntries(Object.entries(process.env).filter(([name]) => !env.names.some((entry) => entry.endsWith("*") ? name.startsWith(entry.slice(0, -1)) : name === entry))),
		...env.add
	};
	const vars = firstVars();
	for (const [name, value] of Object.entries(given)) vars[name] = name === "PATH" || LOADER_PATH.test(name) || LOADER_FILES.test(name) ? keptEntries(name, value).join(":") || (name === "PATH" ? FALLBACK_PATH : void 0) : value;
	return vars;
}
var LOADER_PATH = /^(LD_LIBRARY|DYLD_([A-Z]+_)?(LIBRARY|FRAMEWORK))_PATH$/;
var LOADER_FILES = /^(LD_PRELOAD|LD_AUDIT|DYLD_INSERT_LIBRARIES)$/;
/**
* An empty or relative entry means the working directory. glibc takes ';' in its search path too, ' ' in LD_PRELOAD.
* It looks for a file name with no slash on that path, not in the working directory, so it stays.
*/
var keptEntries = (name, value) => value.split(LOADER_PATH.test(name) ? /[:;]/ : name === "LD_PRELOAD" ? /[: ]/ : ":").filter((entry) => entry.startsWith("/") || /^LD_(PRELOAD|AUDIT)$/.test(name) && /^[^/]+$/.test(entry));
var UNPRINTABLE = new RegExp([
	"\\x1b[PX\\]^_][^\\x07\\x1b\\x9c\\n]*(?:\\x07|\\x1b\\\\|\\x9c)?",
	"\\x1b\\[[0-?]*[ -/]*[@-~]",
	"\\x1b[ -/]*[0-~]",
	"[\\x00-\\x08\\x0b-\\x1f\\x7f-\\x9f]"
].join("|"), "g");
var toText = (bytes) => new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes).replace(UNPRINTABLE, "");
var Head = /* @__PURE__ */ (() => {
	/** Keeps the first bytes and counts the rest as overflow. */
	class Head {
		constructor(maxBytes) {
			_Head_chunks.set(this, []);
			_Head_room.set(this, void 0);
			this.overflowed = false;
			__classPrivateFieldSet(this, _Head_room, maxBytes, "f");
		}
		add(chunk) {
			if (chunk.length > __classPrivateFieldGet(this, _Head_room, "f")) this.overflowed = true;
			if (__classPrivateFieldGet(this, _Head_room, "f") === 0) return;
			__classPrivateFieldGet(this, _Head_chunks, "f").push(chunk.subarray(0, __classPrivateFieldGet(this, _Head_room, "f")));
			__classPrivateFieldSet(this, _Head_room, __classPrivateFieldGet(this, _Head_room, "f") - Math.min(chunk.length, __classPrivateFieldGet(this, _Head_room, "f")), "f");
		}
		text() {
			return toText(Buffer.concat(__classPrivateFieldGet(this, _Head_chunks, "f")));
		}
	}
	_Head_chunks = /* @__PURE__ */ new WeakMap(), _Head_room = /* @__PURE__ */ new WeakMap();
	return Head;
})();
var Answer = /* @__PURE__ */ (() => {
	/** What one stream brings of an exchange. */
	class Answer {
		constructor(marker, maxBytes) {
			_Answer_marker.set(this, void 0);
			/** From the marker on. Until it comes, the last bytes, which may be its start. */
			_Answer_held.set(this, Buffer.alloc(0));
			this.output = new Head(maxBytes);
			__classPrivateFieldSet(this, _Answer_marker, marker, "f");
		}
		add(chunk) {
			if (this.rest !== void 0) return;
			const bytes = Buffer.concat([__classPrivateFieldGet(this, _Answer_held, "f"), chunk]);
			const at = bytes.indexOf(__classPrivateFieldGet(this, _Answer_marker, "f"));
			const before = at < 0 ? Math.max(0, bytes.length - __classPrivateFieldGet(this, _Answer_marker, "f").length + 1) : at;
			this.output.add(bytes.subarray(0, before));
			__classPrivateFieldSet(this, _Answer_held, bytes.subarray(before), "f");
			if (at < 0) return;
			const line = __classPrivateFieldGet(this, _Answer_held, "f").subarray(__classPrivateFieldGet(this, _Answer_marker, "f").length, __classPrivateFieldGet(this, _Answer_marker, "f").length + REST_MAX_BYTES);
			const end = line.indexOf("\n");
			if (end >= 0 || line.length === REST_MAX_BYTES) this.rest = toText(line.subarray(0, end < 0 ? line.length : end));
		}
		/** The output. If the marker never came, all that did. */
		text() {
			if (!__classPrivateFieldGet(this, _Answer_held, "f").includes(__classPrivateFieldGet(this, _Answer_marker, "f"))) this.output.add(__classPrivateFieldGet(this, _Answer_held, "f"));
			return this.output.text();
		}
	}
	_Answer_marker = /* @__PURE__ */ new WeakMap(), _Answer_held = /* @__PURE__ */ new WeakMap();
	return Answer;
})();
function checkTimeout(timeoutMs, program) {
	if (typeof timeoutMs !== "number" || !(timeoutMs >= 1 && timeoutMs <= MAX_TIMEOUT_MS)) throw invalid("timeoutMs must be a number from 1 to " + MAX_TIMEOUT_MS, program);
}
/** 0 is a cap like any other. */
function checkMaxBytes(maxBytes, program) {
	if (!(Number.isSafeInteger(maxBytes) && maxBytes >= 0)) throw invalid("maxBytes must be a whole number that is not negative", program);
}
function limits(options, stop) {
	let late;
	const timer = setTimeout(() => late = setImmediate(() => stop("timed-out")), options.timeoutMs);
	const onAbort = () => stop("aborted");
	options.signal?.addEventListener("abort", onAbort, { once: true });
	return () => {
		clearTimeout(timer);
		clearImmediate(late);
		options.signal?.removeEventListener("abort", onAbort);
	};
}
var invalid = (detail, program = "") => new SecureProcessError("invalid-argument", program, { detail });
var cannotStart = (name, ending) => new SecureProcessError("cannot-start", name, {
	fact: ending.errno,
	detail: ending.detail
});
var errnoOf = (e) => e instanceof SecureFSError ? e.errno : e?.code;
async function isExecutableFile(path) {
	if (!(await fs.promises.stat(path).catch(() => void 0))?.isFile()) return false;
	return fs.promises.access(path, fs.constants.X_OK).then(() => true, () => false);
}
/** Where a path leads, then where each link on the way sits. Fails if nothing is there. */
async function placesOf(path) {
	await fs.promises.stat(path);
	return resolveTrusted(path);
}
var LINUX = globalThis.process?.platform === "linux";
var STDERR_MAX_BYTES = 8192;
var REST_MAX_BYTES = 1024;
var MAX_TIMEOUT_MS = 2 ** 31 - 1;
var DRAIN_MS = 2e3;
var REAP_MS = 2e3;
var POLL_MS = 20;
var PS_MS = 500;
var FALLBACK_PATH = "/usr/bin:/bin";
// node_modules/@anthropic-ai/sdk/tools/agent-toolset/skills.mjs
/**
* Node-only skill plumbing for the agent toolset: downloading a session
* agent's skills into the workdir and extracting the archives. Kept in its own
* file because it is a distinct concern from the tool implementations in
* `node.ts` — distinct enough, and large enough, to review on its own.
*/
var ROOT_OPTIONS$1 = { replacedFiles: "owner-only" };
var SKILL_LIMITS = {
	maxEntries: 1e4,
	maxTotalBytes: 2 ** 30
};
async function setupSkills(ctx, signal) {
	const { client, sessionId } = ctx;
	if (!client) return async () => {};
	const log = loggerFor(client);
	let session = ctx.session;
	if (!session) {
		if (sessionId === void 0) return async () => {};
		log.warn("AgentToolContext.sessionId is deprecated and costs an extra session fetch; fetch the session once and set `session` instead", { component: "agent-tool-context" });
		session = await client.beta.sessions.retrieve(sessionId);
	}
	const workdir = TrustedPath.trust(ctx.workdir);
	const created = /* @__PURE__ */ new Map();
	for (const skill of skillsWithSubagents(session.agent)) try {
		const params = { skill_id: skill.skill_id };
		const version = await client.beta.skills.versions.retrieve(skill.version, params, { signal });
		if (created.has(version.name)) {
			log.warn(`an earlier skill has the name ${JSON.stringify(version.name)}; skipping`, {
				component: "agent-tool-context",
				skill_id: skill.skill_id
			});
			continue;
		}
		const dest = workdir.child("skills").child(version.name);
		const resp = await client.beta.skills.versions.download(version.id, params, { signal });
		const skills = await (await Root.ensure(workdir, ROOT_OPTIONS$1)).ensureRoot("skills");
		await install(resp, skills, `${version.name}/`);
		created.set(version.name, skills);
		log.info("downloaded skill", {
			component: "agent-tool-context",
			skill_id: skill.skill_id,
			version: version.id,
			dest: dest.value
		});
	} catch (e) {
		if (signal?.aborted) break;
		log.warn("failed to download skill", {
			component: "agent-tool-context",
			skill_id: skill.skill_id,
			error: String(e)
		});
	}
	return async () => {
		for (const [name, skills] of created) await skills.removeTree(name).catch((e) => {
			log.warn("failed to clean up skill", {
				component: "agent-tool-context",
				name,
				error: String(e)
			});
		});
	};
}
function skillsWithSubagents({ skills, multiagent }) {
	const subagents = multiagent?.type === "coordinator" ? multiagent.agents : multiagent?.type === "multiagent_20261001" ? [multiagent.subagents, multiagent.workflows].flatMap((member) => member.type === "enabled" ? member.predefined_agents : []) : [];
	const all = [...skills, ...subagents.flatMap((agent) => agent.type === "agent" ? agent.skills : [])];
	return all.filter((skill, i) => all.findIndex(({ skill_id }) => skill_id === skill.skill_id) === i);
}
/**
* Extract a skill download (a zip archive) into the directory `dest`, without the
* archive's single wrapper directory, so files land at `dest/SKILL.md`. What the
* archive has at its top level replaces what `dest` has under the same name.
*
* A connection that drops during the download raises an `APIConnectionError`.
*/
async function extractSkillArchive(resp, dest) {
	try {
		await install(resp, Root.at(TrustedPath.trust(dest), ROOT_OPTIONS$1), "");
	} catch (e) {
		if (e instanceof AnthropicError || isAbortError(e)) throw e;
		throw new AnthropicError(`cannot extract the skill archive: ${castToError(e).message}`, { cause: e });
	}
}
/** Puts `prefix` in front of every path, and replaces nothing until the whole archive is written. */
async function install(resp, into, prefix) {
	if (!resp.body) throw new AnthropicError("skill download response had no body");
	const chunks = [];
	for await (const chunk of iterBody(resp.body)) chunks.push(chunk);
	const files = readZip(Buffer.concat(chunks)).filter(({ name }) => !name.endsWith("/"));
	const wrapper = files[0]?.name.split("/")[0] + "/";
	const skipped = files.every(({ name }) => name.startsWith(wrapper)) ? wrapper.length : 0;
	async function* entries() {
		for (const { name, executable, read } of files) yield {
			path: `new/${prefix}${name.slice(skipped)}`,
			kind: "file",
			executable,
			content: await read()
		};
	}
	const work = `.skill-${uuid4()}`;
	const staged = await into.writeTree(work, entries(), SKILL_LIMITS);
	try {
		await staged.walk("new", {
			ifUnlistable: "refuse",
			maxEntries: null,
			maxDepth: 1
		}, async (entry) => {
			const name = entry.path.slice(4);
			await into.rename(name, `${work}/old/${name}`).catch(async (e) => {
				if (e.errno === "EXDEV") await into.removeTree(name);
				else if (e.code !== "not-found") throw e;
			});
			await into.rename(`${work}/${entry.path}`, name);
		});
	} finally {
		await staged.destroy().catch(() => {});
	}
}
/** Supports stored and deflated members. */
function readZip(zip) {
	const end = zip.lastIndexOf("PK");
	if (end < 0) throw new AnthropicError("the skill archive is not a zip archive");
	let at = zip.readUInt32LE(end + 16);
	return Array.from({ length: zip.readUInt16LE(end + 10) }, () => {
		const stored = zip.readUInt16LE(at + 10) === 0;
		const size = zip.readUInt32LE(at + 20);
		const inflatedSize = zip.readUInt32LE(at + 24);
		const nameEnd = at + 46 + zip.readUInt16LE(at + 28);
		const local = zip.readUInt32LE(at + 42);
		if ([size, inflatedSize].includes(0xffffffff)) throw new AnthropicError("the skill archive is zip64");
		const name = zip.toString("utf8", at + 46, nameEnd).replace(/^\.\/(?=.)/, "");
		if (name.split(/[\\/]/).includes("..")) throw new AnthropicError(`the skill archive has an unsafe path: ${JSON.stringify(name)}`);
		const member = {
			name,
			executable: (zip.readUInt16LE(at + 40) & 73) !== 0,
			async read() {
				const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
				const data = zip.subarray(start, start + size);
				const maxOutputLength = Math.min(inflatedSize || 1, SKILL_LIMITS.maxTotalBytes);
				return stored ? data : util.promisify(zlib.inflateRaw)(data, { maxOutputLength });
			}
		};
		at = nameEnd + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
		return member;
	});
}
// node_modules/@anthropic-ai/sdk/tools/agent-toolset/memories.mjs
/**
* Session-level memory-store download and sync.
*
* A session may have several memory stores attached. This module resolves
* where each store's folder goes on disk, creates it, and reconciles each
* folder with its remote store — the merge rules live on
* {@link SessionMemoryStores}.
*
* Node-only; like `skills.ts`, it is reachable through the shimmed `node.ts`
* entry point.
*/
var _SessionMemoryStores_instances;
var _SessionMemoryStores_client;
var _SessionMemoryStores_workdir;
var _SessionMemoryStores_syncIntervalMs;
var _SessionMemoryStores_syncDeletions;
var _SessionMemoryStores_log;
var _SessionMemoryStores_lastSyncAt;
var _SessionMemoryStores_finished;
var _SessionMemoryStores_stores;
var _SessionMemoryStores_unsaved;
var _SessionMemoryStores_storeRoot;
var _SessionMemoryStores_parentOf;
var _SessionMemoryStores_scanMarker;
var _SessionMemoryStores_syncStore;
var _SessionMemoryStores_save;
var _SessionMemoryStores_findUnsaved;
var _SessionMemoryStores_flushStore;
var _SessionMemoryStores_recover;
var _SessionMemoryStores_listAndSettle;
var _SessionMemoryStores_stampAndPull;
var _SessionMemoryStores_syncPath;
var _SessionMemoryStores_removeLocal;
var _SessionMemoryStores_write;
var _SessionMemoryStores_pullAll;
var _SessionMemoryStores_uploadAll;
var _SessionMemoryStores_listMemories;
var _SessionMemoryStores_upload;
var _SessionMemoryStores_send;
var _SessionMemoryStores_corroboratedDelete;
var _SessionMemoryStores_deleteRemote;
/**
* Time bound the worker puts on each teardown pass — the final
* {@link SessionMemoryStores.finish}, then {@link SessionMemoryStores.flushWrites} —
* so a slow server cannot stall teardown. It also bounds each upload.
*/
var MEMORY_FLUSH_TIMEOUT_MS = 3e4;
/**
* Marker file stamped into every store folder; a sync trusts the folder only
* when it matches. Never itself syncs.
*/
var MARKER_PATH = ".anthropic-memory-store";
var MARKER_VERSION = 1;
function isMarker(rel) {
	return fold(rel) === MARKER_PATH;
}
function markerSha(memoryStoreId) {
	return sha256(`version ${MARKER_VERSION}\n${memoryStoreId}`);
}
/**
* Page sizes for memory listings — the API's maximum per view: `basic` pages
* carry up to 100 items, `full` pages are capped by the server.
*/
var LIST_PAGE_SIZE = 100;
var FULL_LIST_PAGE_SIZE = 20;
/**
* How many single-memory content fetches may be in flight at once during one
* store's pull pass. A sync rarely pulls more than a handful of memories, so
* a higher cap buys nothing in the common case.
*/
var FETCH_CONCURRENCY = 16;
/**
* Per-sync remote-delete cap bounds. The floor lets a small store's
* deletes clear in one pass; the ceiling caps damage on large ones.
*/
var DELETE_CAP_FLOOR = 8;
var DELETE_CAP_CEILING = 50;
/** A write to a memory file waits for a running sync, so no request of a sync may hang for minutes. */
var REQUEST_TIMEOUT_MS = 3e4;
/** How long the result of a `bash` call waits for the upload of the files that the command changed. */
var UPLOAD_AFTER_COMMAND_TIMEOUT_MS = 5e3;
var MAX_FILES_IN_NOTE = 10;
var NOT_SAVED = "not saved to memory, so the change was not made";
var NOT_CONFIRMED = "the memory store did not confirm the change, so read the file again before you retry";
var CHANGED_BY_ANOTHER_SESSION = "another session changed this memory, so the next sync replaces this file with that version. Then read the file and make your change again";
/**
* A session's memory stores could not be mounted.
*
* Thrown by {@link SessionMemoryStores.download} when a store cannot be
* materialised on disk, and by the environment worker when a work item for a
* session that has memory stores and has not terminated carried no sessions
* token to reach them with.
*/
var SessionMemoryError = /* @__PURE__ */ (() => {
	/**
	* A session's memory stores could not be mounted.
	*
	* Thrown by {@link SessionMemoryStores.download} when a store cannot be
	* materialised on disk, and by the environment worker when a work item for a
	* session that has memory stores and has not terminated carried no sessions
	* token to reach them with.
	*/
	class SessionMemoryError extends AnthropicError {
		constructor(message, cause) {
			super(message);
			if (cause !== void 0) this.cause = cause;
		}
	}
	/** @internal */
	SessionMemoryError._errorName = "SessionMemoryError";
	return SessionMemoryError;
})();
/** One sync's remote-delete gate and counters. */
var DeletePass = class {
	constructor(mode, cap, waiveWindow) {
		this.mode = mode;
		this.cap = cap;
		this.waiveWindow = waiveWindow;
		this.attempted = 0;
		this.capped = 0;
		this.suppressed = 0;
	}
	takeSlot() {
		if (this.attempted >= this.cap) {
			this.capped++;
			return false;
		}
		this.attempted++;
		return true;
	}
};
/**
* The memory stores attached to one session, materialised on disk.
*
* {@link SessionMemoryStores.download} creates each
* attached store's directory (its `mount_path`, or a workdir fallback — see
* {@link SessionMemoryStores.download}), pulls its memories, and records each
* one's `content_sha256` as the sync baseline. Each sync
* ({@link SessionMemoryStores.syncIfDue} on the worker's cadence,
* {@link SessionMemoryStores.finish} once at the end) reconciles disk against
* server, per store and per path:
*
* - a memory changed only remotely is written to disk;
* - a file changed only locally is uploaded — an update with a
*   `content_sha256` precondition, or a create for a new file;
* - a file changed on both sides logs a warning and takes the server version;
* - a file the server refuses (too large, invalid content) is skipped —
*   warned once and retried only after the file changes; other files keep
*   syncing;
* - an upload whose response never arrives may still have been saved, so the
*   sha of the bytes sent is remembered until the next sync has listed the
*   server: a memory holding exactly that sha is this sync's own upload, not
*   a remote edit, and a newer local edit goes out over it;
* - a file deleted locally is deleted on the server after a delay and a
*   re-check — never on the first sync that notices, and only up to a
*   per-sync cap. `syncDeletions` gates it;
* - a memory deleted on the server is deleted on disk — unless the local
*   file holds un-pushed edits: a writable store re-creates the memory
*   from the file, a read-only one keeps the file unsynced;
* - a store attached read-only pulls but never pushes.
*
* A download pulls the whole store, so it lists with content included. The
* recurring syncs instead run two phases: a content-free listing (paths and
* shas) drives the merge decisions, then only the memories actually being
* written to disk are fetched, a bounded number at a time. A sync that finds
* nothing changed moves no content at all.
*
* A file whose write to disk failed is never in the baseline, so its absence
* reads as a failed download — it is pulled again, never deleted. A write
* never re-creates a store folder that vanished mid-sync: it fails, and the
* next sync's scan finds whatever is at the path by then — nothing
* (re-downloaded) or someone else's files (left alone) — under the rules
* below.
*
* A store folder that loses its {@link MARKER_PATH} marker, is emptied,
* or vanishes is re-downloaded rather than treated as a mass local
* delete; a folder whose marker names another store is left as found —
* nothing pushed, nothing deleted.
*
* Two things about the store's directory make
* {@link SessionMemoryStores.download} refuse the session outright, with
* {@link SessionMemoryError}: a `mount_path` that is not a clean absolute
* path, and a directory already sitting at that path.
*
* {@link SessionMemoryStores.download} throws on the first store it cannot
* materialise. The syncs never throw: mid-session, one bad store or one bad
* file is logged and the rest continue. Instances are not safe for concurrent
* use, so the worker has its uploads for tool calls take turns with the syncs.
* The worker builds one on its token-scoped sub-client (the memory
* endpoints reject the environment key): `syncIfDue` after each tool call,
* `finish` once at a clean end, a bounded {@link SessionMemoryStores.flushWrites}
* when the session goes idle and in every teardown, `dispose` last.
*/
var SessionMemoryStores = /* @__PURE__ */ (() => {
	/**
	* The memory stores attached to one session, materialised on disk.
	*
	* {@link SessionMemoryStores.download} creates each
	* attached store's directory (its `mount_path`, or a workdir fallback — see
	* {@link SessionMemoryStores.download}), pulls its memories, and records each
	* one's `content_sha256` as the sync baseline. Each sync
	* ({@link SessionMemoryStores.syncIfDue} on the worker's cadence,
	* {@link SessionMemoryStores.finish} once at the end) reconciles disk against
	* server, per store and per path:
	*
	* - a memory changed only remotely is written to disk;
	* - a file changed only locally is uploaded — an update with a
	*   `content_sha256` precondition, or a create for a new file;
	* - a file changed on both sides logs a warning and takes the server version;
	* - a file the server refuses (too large, invalid content) is skipped —
	*   warned once and retried only after the file changes; other files keep
	*   syncing;
	* - an upload whose response never arrives may still have been saved, so the
	*   sha of the bytes sent is remembered until the next sync has listed the
	*   server: a memory holding exactly that sha is this sync's own upload, not
	*   a remote edit, and a newer local edit goes out over it;
	* - a file deleted locally is deleted on the server after a delay and a
	*   re-check — never on the first sync that notices, and only up to a
	*   per-sync cap. `syncDeletions` gates it;
	* - a memory deleted on the server is deleted on disk — unless the local
	*   file holds un-pushed edits: a writable store re-creates the memory
	*   from the file, a read-only one keeps the file unsynced;
	* - a store attached read-only pulls but never pushes.
	*
	* A download pulls the whole store, so it lists with content included. The
	* recurring syncs instead run two phases: a content-free listing (paths and
	* shas) drives the merge decisions, then only the memories actually being
	* written to disk are fetched, a bounded number at a time. A sync that finds
	* nothing changed moves no content at all.
	*
	* A file whose write to disk failed is never in the baseline, so its absence
	* reads as a failed download — it is pulled again, never deleted. A write
	* never re-creates a store folder that vanished mid-sync: it fails, and the
	* next sync's scan finds whatever is at the path by then — nothing
	* (re-downloaded) or someone else's files (left alone) — under the rules
	* below.
	*
	* A store folder that loses its {@link MARKER_PATH} marker, is emptied,
	* or vanishes is re-downloaded rather than treated as a mass local
	* delete; a folder whose marker names another store is left as found —
	* nothing pushed, nothing deleted.
	*
	* Two things about the store's directory make
	* {@link SessionMemoryStores.download} refuse the session outright, with
	* {@link SessionMemoryError}: a `mount_path` that is not a clean absolute
	* path, and a directory already sitting at that path.
	*
	* {@link SessionMemoryStores.download} throws on the first store it cannot
	* materialise. The syncs never throw: mid-session, one bad store or one bad
	* file is logged and the rest continue. Instances are not safe for concurrent
	* use, so the worker has its uploads for tool calls take turns with the syncs.
	* The worker builds one on its token-scoped sub-client (the memory
	* endpoints reject the environment key): `syncIfDue` after each tool call,
	* `finish` once at a clean end, a bounded {@link SessionMemoryStores.flushWrites}
	* when the session goes idle and in every teardown, `dispose` last.
	*/
	class SessionMemoryStores {
		constructor(client, opts) {
			_SessionMemoryStores_instances.add(this);
			_SessionMemoryStores_client.set(this, void 0);
			_SessionMemoryStores_workdir.set(this, void 0);
			_SessionMemoryStores_syncIntervalMs.set(this, void 0);
			_SessionMemoryStores_syncDeletions.set(this, void 0);
			_SessionMemoryStores_log.set(this, void 0);
			_SessionMemoryStores_lastSyncAt.set(this, void 0);
			_SessionMemoryStores_finished.set(this, false);
			_SessionMemoryStores_stores.set(this, []);
			/** The files that were not saved after the last command, and whether a note has listed them. */
			_SessionMemoryStores_unsaved.set(this, /* @__PURE__ */ new Map());
			__classPrivateFieldSet(this, _SessionMemoryStores_client, client, "f");
			__classPrivateFieldSet(this, _SessionMemoryStores_workdir, opts.workdir, "f");
			__classPrivateFieldSet(this, _SessionMemoryStores_syncIntervalMs, opts.syncIntervalMs ?? 15e3, "f");
			checkMemorySyncInterval(__classPrivateFieldGet(this, _SessionMemoryStores_syncIntervalMs, "f"), "syncIntervalMs");
			__classPrivateFieldSet(this, _SessionMemoryStores_syncDeletions, opts.syncDeletions ?? "enabled", "f");
			__classPrivateFieldSet(this, _SessionMemoryStores_log, loggerFor(client), "f");
			__classPrivateFieldSet(this, _SessionMemoryStores_lastSyncAt, performance.now(), "f");
		}
		/**
		* Every attached store's root directory.
		*
		* The worker lists the ones outside the workdir as the file tools' allowed
		* roots, so that they stay reachable.
		*/
		get roots() {
			return __classPrivateFieldGet(this, _SessionMemoryStores_stores, "f").map((s) => s.root);
		}
		/**
		* Root directories of stores attached read-only.
		*
		* The file tools consult this to refuse writes into read-only stores.
		*/
		get readOnlyRoots() {
			return __classPrivateFieldGet(this, _SessionMemoryStores_stores, "f").filter((s) => s.readOnly).map((s) => s.root);
		}
		async download(session, signal) {
			for (const resource of session.resources) {
				if (resource.type !== "memory_store") continue;
				const root = path.resolve(__classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_storeRoot).call(this, resource));
				let created;
				try {
					let files;
					try {
						const parent = await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_parentOf).call(this, root);
						created = await parent.createRoot(path.basename(root));
						files = await parent.ensureRoot(path.basename(root));
					} catch (e) {
						if (e instanceof SecureFSError && e.code === "exists") throw new SessionMemoryError(`something already exists at the memory store's path: ${root} (memory_store_id=${resource.memory_store_id}); it must not exist when the session starts`);
						throw new SessionMemoryError(`cannot create the memory store's folder: ${root} (memory_store_id=${resource.memory_store_id}): ${e}; the worker host must make this mount path writable`, e);
					}
					const store = {
						memoryStoreId: resource.memory_store_id,
						root,
						created,
						files,
						folder: (await resolveTrusted(root))[0],
						readOnly: resource.access === "read_only",
						hashes: /* @__PURE__ */ new Map(),
						baseline: /* @__PURE__ */ new Map(),
						ids: /* @__PURE__ */ new Map(),
						refusedShas: /* @__PURE__ */ new Map(),
						uploadErrors: /* @__PURE__ */ new Map(),
						pendingDeletes: /* @__PURE__ */ new Map(),
						toRestore: /* @__PURE__ */ new Map(),
						sentShas: /* @__PURE__ */ new Map(),
						shasBeforeWrite: /* @__PURE__ */ new Map()
					};
					await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_stampAndPull).call(this, store, { signal });
					__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").info("downloaded memories", {
						count: store.baseline.size,
						memory_store_id: store.memoryStoreId,
						dest: store.root
					});
					__classPrivateFieldGet(this, _SessionMemoryStores_stores, "f").push(store);
				} catch (e) {
					await created?.destroy().catch(() => {});
					if (e instanceof SessionMemoryError) throw e;
					throw new SessionMemoryError(`failed to download memory store memory_store_id=${resource.memory_store_id}: ${e}`, e);
				}
			}
			__classPrivateFieldSet(this, _SessionMemoryStores_lastSyncAt, performance.now(), "f");
		}
		async finish(signal) {
			if (__classPrivateFieldGet(this, _SessionMemoryStores_finished, "f")) throw new AnthropicError("finish() was already called: it is the session's last sync and runs once");
			__classPrivateFieldSet(this, _SessionMemoryStores_finished, true, "f");
			await this.syncAll(true, signal);
		}
		/** @internal — reconcile every store once; the tests' deterministic driver */
		async syncAll(final, signal) {
			await Promise.all(__classPrivateFieldGet(this, _SessionMemoryStores_stores, "f").map((store) => __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_syncStore).call(this, store, final, signal)));
			__classPrivateFieldSet(this, _SessionMemoryStores_lastSyncAt, performance.now(), "f");
		}
		/** @internal — the files that are missing now get pulled again instead of deleted; never throws */
		async restoreMissing() {
			for (const store of __classPrivateFieldGet(this, _SessionMemoryStores_stores, "f")) {
				const local = await hashFiles(store).catch(() => void 0);
				for (const rel of [...store.baseline.keys(), ...store.sentShas.keys()]) if (!local?.[rel]) store.toRestore.set(rel, performance.now());
			}
		}
		async syncIfDue(signal) {
			if (performance.now() - __classPrivateFieldGet(this, _SessionMemoryStores_lastSyncAt, "f") < __classPrivateFieldGet(this, _SessionMemoryStores_syncIntervalMs, "f")) return;
			await this.syncAll(false, signal);
		}
		/**
		* Saves `content` to the store whose folder holds the canonical path `file`, and then writes the file.
		* Returns `false` and does nothing if `file` is in no store's folder.
		* @internal
		*/
		async writeFile(file, content, opts) {
			const store = __classPrivateFieldGet(this, _SessionMemoryStores_stores, "f").find(({ folder }) => isInside(folder, file));
			if (!store) {
				const similar = __classPrivateFieldGet(this, _SessionMemoryStores_stores, "f").find(({ folder }) => isInside(fold(folder), fold(file)));
				if (!similar) return false;
				throw new ToolError(`${NOT_SAVED}: the path of this memory folder is ${similar.root}.`);
			}
			if (store.readOnly) throw new ToolError(`${NOT_SAVED}: this memory store is read-only.`);
			const rel = path.relative(store.folder, file).split(path.sep).join("/");
			const save = async (stop, deadline) => {
				try {
					await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_save).call(this, store, rel, content, opts.replacing, stop, deadline);
				} catch (e) {
					if (e instanceof ConflictError) await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_syncStore).call(this, store, false, stop, deadline);
					throw e;
				}
			};
			await withDeadline(MEMORY_FLUSH_TIMEOUT_MS, async (deadline) => {
				const stop = new AbortController();
				const unlink = [linkAbort(opts.signal, stop), linkAbort(deadline, stop)];
				try {
					await opts.inTurn(() => save(stop.signal, deadline), stop.signal);
				} catch (e) {
					if (e instanceof ToolError) throw e;
					__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("a write to a memory file failed", {
						path: rel,
						memory_store_id: store.memoryStoreId,
						error: String(e)
					});
					throw new ToolError(e instanceof SecureFSError ? `${NOT_SAVED}: ${e.message}` : e instanceof ConflictError ? `${NOT_SAVED}: ${reasonOf(e)}. Read the file again before you retry.` : is4xx(e) ? `${NOT_SAVED}: ${reasonOf(e)}` : deadline.aborted ? `${NOT_CONFIRMED}: no answer within ${MEMORY_FLUSH_TIMEOUT_MS / 1e3} seconds` : `${NOT_CONFIRMED}: ${reasonOf(e)}`);
				} finally {
					for (const cleanup of unlink) cleanup();
				}
			});
			return true;
		}
		/**
		* Uploads the changed files, waiting at most `UPLOAD_AFTER_COMMAND_TIMEOUT_MS`, and returns a note
		* for the agent that lists the files that are still not saved, once for each content and reason.
		* Never throws.
		* @internal
		*/
		async saveChangedFiles(opts) {
			let unsaved = await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_findUnsaved).call(this);
			if (unsaved.some((file) => !__classPrivateFieldGet(this, _SessionMemoryStores_unsaved, "f").has(JSON.stringify(file)))) await withDeadline(UPLOAD_AFTER_COMMAND_TIMEOUT_MS, async (deadline) => {
				const stop = new AbortController();
				const unlink = [linkAbort(opts.signal, stop), linkAbort(deadline, stop)];
				const flush = async () => {
					await Promise.all(__classPrivateFieldGet(this, _SessionMemoryStores_stores, "f").map((store) => __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_flushStore).call(this, store, stop.signal, deadline, { alwaysList: false })));
					unsaved = await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_findUnsaved).call(this);
				};
				await opts.inTurn(flush, stop.signal).catch(() => {});
				for (const cleanup of unlink) cleanup();
			});
			const fresh = unsaved.filter((file) => !__classPrivateFieldGet(this, _SessionMemoryStores_unsaved, "f").get(JSON.stringify(file))).sort((a, b) => a.file < b.file ? -1 : 1);
			const later = fresh.splice(MAX_FILES_IN_NOTE);
			if (!opts.signal?.aborted) {
				__classPrivateFieldSet(this, _SessionMemoryStores_unsaved, new Map(unsaved.map((file) => [JSON.stringify(file), true])), "f");
				for (const file of later) __classPrivateFieldGet(this, _SessionMemoryStores_unsaved, "f").set(JSON.stringify(file), false);
			}
			if (fresh.length === 0) return void 0;
			const lines = fresh.map(({ file, why }) => `${file}: ${why ?? "not uploaded yet, and the upload will be tried again"}`);
			if (later.length > 0) lines.push(`and ${later.length} more files, which the next bash results list`);
			return "[These memory files are not saved, so each one is the only copy of its current content, including anything you merged into it from files you deleted. That content is lost if the session ends first. Each line says why. Fix what you can, for example by splitting a file that is too large. A file is listed again only if it or its reason changes.\n" + lines.join("\n") + "]";
		}
		async flushWrites(signal, deadline = signal) {
			await Promise.all(__classPrivateFieldGet(this, _SessionMemoryStores_stores, "f").map((store) => __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_flushStore).call(this, store, signal, deadline)));
		}
		/**
		* Remove every store directory that {@link SessionMemoryStores.download}
		* created. A folder that fails the marker check is kept — sync left it as
		* found, so must dispose.
		*/
		async dispose() {
			for (const store of __classPrivateFieldGet(this, _SessionMemoryStores_stores, "f")) {
				try {
					const scan = await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_scanMarker).call(this, store);
					if (!scan.markerOk && Object.keys(scan.files).length > 0) {
						__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn(`${scan.distrustReason}; leaving the memory store folder on disk`, {
							root: store.root,
							memory_store_id: store.memoryStoreId
						});
						continue;
					}
					await store.created.destroy();
				} catch (e) {
					if (!(e instanceof SecureFSError)) throw e;
					__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("failed to remove the memory store folder", {
						root: store.root,
						memory_store_id: store.memoryStoreId,
						error: String(e)
					});
					continue;
				}
				__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").info("removed memory store dir", {
					dest: store.root,
					memory_store_id: store.memoryStoreId
				});
			}
		}
	}
	_SessionMemoryStores_client = /* @__PURE__ */ new WeakMap(), _SessionMemoryStores_workdir = /* @__PURE__ */ new WeakMap(), _SessionMemoryStores_syncIntervalMs = /* @__PURE__ */ new WeakMap(), _SessionMemoryStores_syncDeletions = /* @__PURE__ */ new WeakMap(), _SessionMemoryStores_log = /* @__PURE__ */ new WeakMap(), _SessionMemoryStores_lastSyncAt = /* @__PURE__ */ new WeakMap(), _SessionMemoryStores_finished = /* @__PURE__ */ new WeakMap(), _SessionMemoryStores_stores = /* @__PURE__ */ new WeakMap(), _SessionMemoryStores_unsaved = /* @__PURE__ */ new WeakMap(), _SessionMemoryStores_instances = /* @__PURE__ */ new WeakSet(), _SessionMemoryStores_storeRoot = function _SessionMemoryStores_storeRoot(resource) {
		if (resource.mount_path) {
			if (!resource.mount_path.startsWith("/") || resource.mount_path.split("/").includes("..")) throw new SessionMemoryError(`memory store mount_path is not a clean absolute path: ${JSON.stringify(resource.mount_path)} (memory_store_id=${resource.memory_store_id})`);
			return resource.mount_path;
		}
		return path.join(__classPrivateFieldGet(this, _SessionMemoryStores_workdir, "f"), "memory", resource.name || resource.memory_store_id);
	}, _SessionMemoryStores_parentOf = async function _SessionMemoryStores_parentOf(root) {
		const dir = path.dirname(root);
		const names = path.relative(__classPrivateFieldGet(this, _SessionMemoryStores_workdir, "f"), dir).split(path.sep);
		const inWorkdir = names[0] !== "..";
		let parent = await Root.ensure(TrustedPath.trust(inWorkdir ? __classPrivateFieldGet(this, _SessionMemoryStores_workdir, "f") : dir), { replacedFiles: "keep-permissions" });
		if (inWorkdir) for (const name of names.filter(Boolean)) parent = await parent.ensureRoot(name);
		return parent;
	}, _SessionMemoryStores_scanMarker = async function _SessionMemoryStores_scanMarker(store) {
		const startedAt = performance.now();
		const local = await hashFiles(store);
		for (const [rel, missingAt] of store.toRestore) if (missingAt < startedAt && rel in local) store.toRestore.delete(rel);
		const marker = local[MARKER_PATH];
		for (const rel of Object.keys(local).filter(isMarker)) delete local[rel];
		if (marker === markerSha(store.memoryStoreId)) return {
			files: local,
			markerOk: true,
			distrustReason: null
		};
		return {
			files: local,
			markerOk: false,
			distrustReason: marker !== void 0 ? "the marker file does not match this store" : "the marker file is gone"
		};
	}, _SessionMemoryStores_syncStore = async function _SessionMemoryStores_syncStore(store, final, signal, deadline = final ? signal : void 0) {
		try {
			const scan = await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_scanMarker).call(this, store);
			const local = scan.files;
			if (!scan.markerOk) {
				if (Object.keys(local).length > 0) {
					__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn(`${scan.distrustReason}; leaving the memory store folder as found and not syncing`, {
						root: store.root,
						memory_store_id: store.memoryStoreId
					});
					return;
				}
				await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_recover).call(this, store, "the folder or its marker is gone", signal);
				return;
			}
			const remote = await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_listAndSettle).call(this, store, signal);
			if (Object.keys(local).length === 0 && store.baseline.size > 1) {
				await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_recover).call(this, store, "every memory file is gone at once", signal);
				return;
			}
			const deletes = new DeletePass(__classPrivateFieldGet(this, _SessionMemoryStores_syncDeletions, "f"), Math.max(DELETE_CAP_FLOOR, Math.min(DELETE_CAP_CEILING, Math.floor(store.baseline.size / 4))), final);
			const pulls = [];
			for (const [rel, { sha }] of store.uploadErrors) if (store.refusedShas.get(rel) !== sha) store.uploadErrors.delete(rel);
			const paths = [.../* @__PURE__ */ new Set([
				...remote.keys(),
				...Object.keys(local),
				...store.baseline.keys()
			])].sort();
			for (const rel of paths) {
				signal?.throwIfAborted();
				const sha = await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_syncPath).call(this, store, rel, remote.get(rel), local[rel], pulls, deletes, signal, deadline);
				if (sha !== void 0) store.baseline.set(rel, sha);
				else store.baseline.delete(rel);
			}
			await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_pullAll).call(this, store, pulls, signal);
			if (deletes.suppressed > 0) __classPrivateFieldGet(this, _SessionMemoryStores_log, "f").debug("remote deletes are disabled; locally deleted memories stay on the server", {
				count: deletes.suppressed,
				memory_store_id: store.memoryStoreId
			});
			if (deletes.capped > 0) __classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn(`delete cap reached: ${deletes.mode === "log_only" ? "would send" : "sent"} ${deletes.attempted} deletes, held ${deletes.capped} for later syncs`, { memory_store_id: store.memoryStoreId });
		} catch (e) {
			if (signal?.aborted) return;
			__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("memory sync failed", {
				memory_store_id: store.memoryStoreId,
				error: String(e)
			});
		}
	}, _SessionMemoryStores_save = async function _SessionMemoryStores_save(store, rel, content, replacing, signal, deadline) {
		if (!store.baseline.has(rel)) rel = await pathOnDisk(store.files, rel);
		if (isMarker(rel)) throw new ToolError(`${NOT_SAVED}: this file marks the folder as a memory store.`);
		if (await hashFile(store.files, ".anthropic-memory-store") !== markerSha(store.memoryStoreId)) throw new ToolError(`${NOT_SAVED}: the folder cannot sync without its original ${MARKER_PATH} file.`);
		const shaOnDisk = await hashFile(store.files, rel);
		await store.files.pathForSubprocess(rel).catch((e) => {
			if (e.code !== "not-found") throw e;
		});
		if (replacing !== void 0 && shaOnDisk !== sha256(replacing)) throw new ToolError(`${NOT_SAVED}: the file changed in the meantime. Read it again before you retry.`);
		if (store.sentShas.has(rel)) await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_listAndSettle).call(this, store, signal);
		const existing = lastSynced(store, rel);
		store.shasBeforeWrite.set(rel, shaOnDisk);
		let sha;
		try {
			sha = await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_send).call(this, store, rel, content, existing, deadline).catch((e) => {
				if (existing && isStatus(e, 404)) return __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_send).call(this, store, rel, content, void 0, deadline);
				throw e;
			});
		} catch (e) {
			if (!(e instanceof ConflictError)) throw e;
			sha = sha256(content);
			if ((await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_listAndSettle).call(this, store, signal)).get(rel)?.content_sha256 !== sha) throw e;
		}
		store.sentShas.set(rel, /* @__PURE__ */ new Set([sha]));
		if (!await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_write).call(this, store, rel, content)) throw new ToolError("the memory store saved this, but the file could not be written.");
		store.baseline.set(rel, sha);
		store.sentShas.delete(rel);
	}, _SessionMemoryStores_findUnsaved = async function _SessionMemoryStores_findUnsaved() {
		const unsaved = [];
		for (const store of __classPrivateFieldGet(this, _SessionMemoryStores_stores, "f")) {
			const { root } = store;
			const files = await hashFiles(store).catch(() => void 0);
			if (!files) {
				unsaved.push({
					file: root,
					why: "the folder or a file in it cannot be read, so it cannot sync"
				});
				continue;
			}
			for (const [rel, sha] of Object.entries(files)) {
				if (sha === store.baseline.get(rel) || isMarker(rel)) continue;
				const error = store.uploadErrors.get(rel);
				const why = store.readOnly ? "the memory store is read-only" : files[".anthropic-memory-store"] !== markerSha(store.memoryStoreId) ? `the folder cannot sync without its original ${MARKER_PATH} file` : error?.sha === sha ? error.why : void 0;
				unsaved.push({
					file: path.join(root, rel),
					sha,
					why
				});
			}
		}
		return unsaved;
	}, _SessionMemoryStores_flushStore = async function _SessionMemoryStores_flushStore(store, signal, deadline, { alwaysList } = { alwaysList: true }) {
		const dirty = /* @__PURE__ */ new Map();
		const unsent = /* @__PURE__ */ new Set();
		const push = async () => {
			if (store.readOnly) return;
			const scan = await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_scanMarker).call(this, store);
			if (!scan.markerOk) {
				__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn(`${scan.distrustReason}; not uploading anything from the memory store folder`, {
					root: store.root,
					memory_store_id: store.memoryStoreId
				});
				return;
			}
			for (const [rel, sha] of Object.entries(scan.files)) if ((sha !== store.baseline.get(rel) || store.sentShas.has(rel)) && store.refusedShas.get(rel) !== sha) {
				dirty.set(rel, sha);
				unsent.add(rel);
			}
			if (dirty.size === 0 || signal?.aborted) return;
			const hasFailedUpload = () => [...dirty.keys()].some((rel) => store.sentShas.has(rel));
			const mustList = alwaysList || hasFailedUpload();
			const remote = mustList ? await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_listAndSettle).call(this, store, signal) : void 0;
			const uploads = [];
			for (const rel of [...dirty.keys()].sort()) {
				const localSha = dirty.get(rel);
				const baseSha = store.baseline.get(rel);
				const existing = remote ? remote.get(rel) : lastSynced(store, rel);
				if (localSha === baseSha) {
					unsent.delete(rel);
					continue;
				}
				if (existing !== void 0 && existing.content_sha256 === localSha) {
					store.baseline.set(rel, existing.content_sha256);
					unsent.delete(rel);
					continue;
				}
				if (existing !== void 0 && existing.content_sha256 !== baseSha) {
					__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("memory changed both locally and remotely; the flush leaves the remote version", {
						path: rel,
						memory_store_id: store.memoryStoreId
					});
					store.uploadErrors.set(rel, {
						sha: localSha,
						why: CHANGED_BY_ANOTHER_SESSION
					});
					__classPrivateFieldSet(this, _SessionMemoryStores_lastSyncAt, -1e400, "f");
					unsent.delete(rel);
					continue;
				}
				uploads.push([
					rel,
					localSha,
					existing
				]);
			}
			await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_uploadAll).call(this, store, uploads, unsent, signal, deadline);
			if (!mustList && hasFailedUpload()) await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_flushStore).call(this, store, signal, deadline);
		};
		try {
			await settledOrAborted(push(), deadline);
			if (signal?.aborted && unsent.size > 0) __classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn(`memory flush cut off part-way; ${unsent.size} of ${dirty.size} changed files had not finished uploading`, { memory_store_id: store.memoryStoreId });
		} catch (e) {
			__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("memory flush failed", {
				memory_store_id: store.memoryStoreId,
				error: String(e)
			});
		}
	}, _SessionMemoryStores_recover = async function _SessionMemoryStores_recover(store, reason, signal) {
		__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn(`${reason}; re-downloading the memory store folder instead of syncing`, {
			root: store.root,
			memory_store_id: store.memoryStoreId
		});
		await (await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_parentOf).call(this, store.root)).ensureRoot(path.basename(store.root));
		await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_stampAndPull).call(this, store, {
			signal,
			timeout: REQUEST_TIMEOUT_MS
		});
	}, _SessionMemoryStores_listAndSettle = async function _SessionMemoryStores_listAndSettle(store, signal) {
		const remote = /* @__PURE__ */ new Map();
		const options = {
			signal,
			timeout: REQUEST_TIMEOUT_MS
		};
		for await (const [rel, item] of __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_listMemories).call(this, store.memoryStoreId, "basic", options)) {
			signal?.throwIfAborted();
			remote.set(rel, item);
		}
		store.ids = new Map([...remote].map(([rel, item]) => [rel, item.id]));
		for (const [rel, shas] of store.sentShas) {
			const sha = remote.get(rel)?.content_sha256;
			if (sha !== void 0 && shas.has(sha)) {
				const shaBefore = store.shasBeforeWrite.get(rel);
				if (shaBefore !== void 0) {
					const shaNow = await hashFile(store.files, rel).catch(() => null);
					if (shaNow === null || shaNow === shaBefore) {
						store.sentShas.set(rel, /* @__PURE__ */ new Set([sha]));
						continue;
					}
				}
				store.baseline.set(rel, sha);
			}
			store.sentShas.delete(rel);
		}
		return remote;
	}, _SessionMemoryStores_stampAndPull = async function _SessionMemoryStores_stampAndPull(store, options) {
		store.baseline = /* @__PURE__ */ new Map();
		store.sentShas.clear();
		store.pendingDeletes.clear();
		store.toRestore.clear();
		const marker = `version ${MARKER_VERSION}\n${store.memoryStoreId}`;
		await store.files.write(MARKER_PATH, marker, { ifExists: "replace" });
		for await (const [rel, item] of __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_listMemories).call(this, store.memoryStoreId, "full", options)) {
			store.ids.set(rel, item.id);
			if (await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_write).call(this, store, rel, item.content ?? "")) store.baseline.set(rel, item.content_sha256);
		}
	}, _SessionMemoryStores_syncPath = async function _SessionMemoryStores_syncPath(store, rel, remote, localSha, pulls, deletes, signal, deadline) {
		const baseSha = store.baseline.get(rel);
		if (localSha !== void 0) store.pendingDeletes.delete(rel);
		if (!remote) {
			if (localSha === void 0) {
				store.pendingDeletes.delete(rel);
				return;
			}
			if (baseSha !== void 0) {
				if (localSha === baseSha) {
					const fresh = await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_removeLocal).call(this, store, rel, baseSha);
					if (fresh === void 0) return void 0;
					if (fresh === baseSha) return baseSha;
					localSha = fresh;
				}
				if (store.readOnly) __classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("memory deleted remotely but edited locally; keeping the file, which a read-only store cannot push", {
					path: rel,
					memory_store_id: store.memoryStoreId
				});
				else if (store.refusedShas.get(rel) !== localSha) __classPrivateFieldGet(this, _SessionMemoryStores_log, "f").info("memory deleted remotely but edited locally; re-creating it from the file", {
					path: rel,
					memory_store_id: store.memoryStoreId
				});
			}
			if (store.readOnly) return void 0;
			if (store.refusedShas.get(rel) === localSha) return void 0;
			return await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_upload).call(this, store, rel, localSha, void 0, deadline);
		}
		const remoteSha = remote.content_sha256;
		const remoteChanged = remoteSha !== baseSha;
		const locallyEdited = localSha !== void 0 && localSha !== baseSha && localSha !== remoteSha;
		const localChanged = !store.readOnly && locallyEdited;
		if (localSha === void 0 && baseSha !== void 0) {
			if (remoteChanged) __classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("memory deleted locally but changed remotely; restoring the remote version", {
				path: rel,
				memory_store_id: store.memoryStoreId
			});
			if (remoteChanged || store.toRestore.has(rel)) {
				store.pendingDeletes.delete(rel);
				pulls.push([rel, remote]);
			} else if (!store.readOnly) return await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_corroboratedDelete).call(this, store, rel, remote, baseSha, deletes, signal);
			return baseSha;
		}
		if (remoteChanged) {
			if (localSha === remoteSha) return remoteSha;
			if (locallyEdited) __classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("memory changed both locally and remotely; keeping the remote version", {
				path: rel,
				memory_store_id: store.memoryStoreId
			});
			pulls.push([rel, remote]);
			return baseSha;
		}
		if (localChanged) {
			if (store.refusedShas.get(rel) === localSha) return remoteSha;
			return await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_upload).call(this, store, rel, localSha, remote, deadline) ?? remoteSha;
		}
		return remoteSha;
	}, _SessionMemoryStores_removeLocal = async function _SessionMemoryStores_removeLocal(store, rel, expectSha) {
		let freshSha;
		try {
			freshSha = await hashFile(store.files, rel);
		} catch (e) {
			if (!(e instanceof SecureFSError)) throw e;
			return expectSha;
		}
		if (freshSha === null) return void 0;
		if (freshSha !== expectSha) return freshSha;
		try {
			await store.files.remove(rel);
		} catch (e) {
			if (!(e instanceof SecureFSError)) throw e;
			__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("failed to remove memory deleted remotely", {
				path: rel,
				memory_store_id: store.memoryStoreId,
				error: String(e)
			});
			return expectSha;
		}
	}, _SessionMemoryStores_write = async function _SessionMemoryStores_write(store, rel, content) {
		try {
			const names = rel.split("/");
			const { value: folder } = await store.files.pathForSubprocess("");
			let found;
			for (const i of names.keys()) {
				const upTo = names.slice(0, i + 1);
				found = await store.files.pathForSubprocess(upTo.join("/")).catch(() => void 0);
				if (found && found.value !== [folder, ...upTo].join(path.sep)) throw new SecureFSError("invalid-path", rel, { detail: "it leads to another file" });
			}
			await store.files.write(rel, content, { ifExists: found ? "replace" : "refuse" });
		} catch (e) {
			if (!(e instanceof SecureFSError)) throw e;
			__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("failed to write memory", {
				path: rel,
				memory_store_id: store.memoryStoreId,
				error: String(e)
			});
			return false;
		}
		return true;
	}, _SessionMemoryStores_pullAll = async function _SessionMemoryStores_pullAll(store, pulls, signal) {
		if (pulls.length === 0) return;
		const pullOne = async (rel, listed) => {
			let item;
			try {
				item = checkJSON(await __classPrivateFieldGet(this, _SessionMemoryStores_client, "f").beta.memoryStores.memories.retrieve(listed.id, {
					memory_store_id: store.memoryStoreId,
					view: "full"
				}, {
					signal,
					timeout: REQUEST_TIMEOUT_MS
				}));
			} catch (e) {
				if (isStatus(e, 404)) return;
				__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("failed to fetch memory content", {
					path: rel,
					memory_store_id: store.memoryStoreId,
					error: String(e)
				});
				return;
			}
			if (await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_write).call(this, store, rel, item.content ?? "")) {
				store.baseline.set(rel, item.content_sha256);
				store.toRestore.delete(rel);
			}
		};
		const queue = pulls[Symbol.iterator]();
		const worker = async () => {
			for (const [rel, listed] of queue) await pullOne(rel, listed);
		};
		await Promise.all(Array.from({ length: Math.min(FETCH_CONCURRENCY, pulls.length) }, worker));
	}, _SessionMemoryStores_uploadAll = async function _SessionMemoryStores_uploadAll(store, uploads, unsent, signal, deadline) {
		const queue = uploads[Symbol.iterator]();
		const worker = async () => {
			for (const [rel, localSha, existing] of queue) {
				if (signal?.aborted) return;
				const sha = await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_upload).call(this, store, rel, localSha, existing, deadline);
				if (sha !== void 0) store.baseline.set(rel, sha);
				if (!deadline?.aborted) unsent.delete(rel);
			}
		};
		await Promise.all(Array.from({ length: Math.min(32, uploads.length) }, worker));
	}, _SessionMemoryStores_listMemories = async function* _SessionMemoryStores_listMemories(memoryStoreId, view, options) {
		const limit = view === "basic" ? LIST_PAGE_SIZE : FULL_LIST_PAGE_SIZE;
		const { memories } = __classPrivateFieldGet(this, _SessionMemoryStores_client, "f").beta.memoryStores;
		const firstPage = await memories.list(memoryStoreId, {
			view,
			limit
		}, options);
		for await (const page of firstPage.iterPages()) {
			checkJSON(page["body"]);
			for (const item of page.data) {
				if (item.type !== "memory") continue;
				const rel = item.path.replace(/^\/+/, "");
				if (isMarker(rel)) {
					__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("the server listed the reserved marker path; skipping", {
						path: item.path,
						memory_store_id: memoryStoreId
					});
					continue;
				}
				yield [rel, item];
			}
		}
	}, _SessionMemoryStores_upload = async function _SessionMemoryStores_upload(store, rel, localSha, existing, deadline) {
		try {
			const data = await store.files.read(rel, { maxBytes: null });
			if (data === void 0) return void 0;
			store.shasBeforeWrite.delete(rel);
			const content = new TextDecoder("utf-8", { ignoreBOM: true }).decode(data);
			if (!Buffer.from(content).equals(data)) throw new ToolError("the file is not valid utf-8");
			return await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_send).call(this, store, rel, content, existing, deadline);
		} catch (e) {
			if (existing && isStatus(e, 404)) return await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_upload).call(this, store, rel, localSha, void 0, deadline);
			const permanent = e instanceof ToolError || isStatus(e, 400) || isStatus(e, 413);
			if (e instanceof ToolError) store.uploadErrors.set(rel, {
				sha: localSha,
				why: e.message
			});
			else if (e instanceof APIError && is4xx(e) && !isStatus(e, 408) && !isStatus(e, 429)) store.uploadErrors.set(rel, {
				sha: localSha,
				why: e.apiMessage || `status ${e.status}`
			});
			if (existing && isStatus(e, 409)) __classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("memory changed both locally and remotely; the upload was refused and the local edit loses", {
				path: rel,
				memory_store_id: store.memoryStoreId
			});
			else if (permanent && localSha !== void 0) {
				store.refusedShas.set(rel, localSha);
				__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("the server rejected this memory file, so it stays un-synced until its content changes", {
					path: rel,
					memory_store_id: store.memoryStoreId,
					rejection: String(e)
				});
			} else __classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("failed to upload memory", {
				path: rel,
				memory_store_id: store.memoryStoreId,
				error: String(e)
			});
			return;
		}
	}, _SessionMemoryStores_send = async function _SessionMemoryStores_send(store, rel, content, existing, deadline) {
		const sha = sha256(content);
		const unsettled = store.sentShas.get(rel) ?? /* @__PURE__ */ new Set();
		store.sentShas.set(rel, unsettled.add(sha));
		const { memories } = __classPrivateFieldGet(this, _SessionMemoryStores_client, "f").beta.memoryStores;
		const send = (signal) => existing ? memories.update(existing.id, {
			memory_store_id: store.memoryStoreId,
			content,
			precondition: {
				type: "content_sha256",
				content_sha256: existing.content_sha256
			}
		}, { signal }) : memories.create(store.memoryStoreId, {
			path: "/" + rel,
			content
		}, { signal });
		let item;
		try {
			item = checkJSON(await withDeadline(MEMORY_FLUSH_TIMEOUT_MS, send, deadline));
		} catch (e) {
			if (isStatus(e, 400) || isStatus(e, 413)) unsettled.delete(sha);
			if (unsettled.size === 0) store.sentShas.delete(rel);
			throw e;
		}
		store.refusedShas.delete(rel);
		store.sentShas.delete(rel);
		store.ids.set(rel, item.id);
		return item.content_sha256;
	}, _SessionMemoryStores_corroboratedDelete = async function _SessionMemoryStores_corroboratedDelete(store, rel, remote, baseSha, deletes, signal) {
		if (deletes.mode === "disabled") {
			deletes.suppressed++;
			return baseSha;
		}
		let firstAbsent = store.pendingDeletes.get(rel);
		if (firstAbsent === void 0) {
			firstAbsent = performance.now();
			store.pendingDeletes.set(rel, firstAbsent);
		}
		if (!deletes.waiveWindow && performance.now() - firstAbsent < 3e4) return baseSha;
		let markerOk;
		let stillAbsent;
		try {
			markerOk = await hashFile(store.files, MARKER_PATH) === markerSha(store.memoryStoreId);
			stillAbsent = await hashFile(store.files, rel) === null;
		} catch (e) {
			if (!(e instanceof SecureFSError)) throw e;
			markerOk = stillAbsent = false;
		}
		if (!markerOk) return baseSha;
		if (!stillAbsent) {
			store.pendingDeletes.delete(rel);
			return baseSha;
		}
		if (!deletes.takeSlot()) return baseSha;
		if (deletes.mode === "log_only") {
			__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").info("log-only: sync would delete this memory on the server", {
				path: rel,
				memory_store_id: store.memoryStoreId
			});
			return baseSha;
		}
		const sha = await __classPrivateFieldGet(this, _SessionMemoryStores_instances, "m", _SessionMemoryStores_deleteRemote).call(this, store, rel, remote, baseSha, signal);
		if (sha === void 0) store.pendingDeletes.delete(rel);
		return sha;
	}, _SessionMemoryStores_deleteRemote = async function _SessionMemoryStores_deleteRemote(store, rel, remote, baseSha, signal) {
		try {
			await __classPrivateFieldGet(this, _SessionMemoryStores_client, "f").beta.memoryStores.memories.delete(remote.id, {
				memory_store_id: store.memoryStoreId,
				expected_content_sha256: baseSha
			}, {
				signal,
				timeout: REQUEST_TIMEOUT_MS
			});
		} catch (e) {
			if (isStatus(e, 404)) return void 0;
			if (isStatus(e, 409) || isStatus(e, 412)) __classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("memory deleted locally but changed remotely; keeping the remote version", {
				path: rel,
				memory_store_id: store.memoryStoreId
			});
			else __classPrivateFieldGet(this, _SessionMemoryStores_log, "f").warn("failed to delete memory", {
				path: rel,
				memory_store_id: store.memoryStoreId,
				error: String(e)
			});
			return baseSha;
		}
		__classPrivateFieldGet(this, _SessionMemoryStores_log, "f").info("propagated local deletion", {
			path: rel,
			memory_store_id: store.memoryStoreId
		});
	};
	return SessionMemoryStores;
})();
function sha256(text) {
	return crypto.createHash("sha256").update(text, "utf-8").digest("hex");
}
/** One spelling for the names that some disk takes for the same file. */
function fold(p) {
	return foldName(p, false);
}
function isInside(dir, p) {
	return (p + path.sep).startsWith(dir + path.sep);
}
/** `{rel → sha}` of every file, and none when the folder is gone. Links are no files. */
async function hashFiles({ files, hashes }) {
	const shas = Object.create(null);
	const visit = async ({ path: rel, kind, size, mtimeNs, ctimeNs }) => {
		if (kind !== "file") return;
		const version = [
			size,
			mtimeNs,
			ctimeNs
		].join();
		const cached = hashes.get(rel);
		const sha = cached?.version === version ? cached.sha : await hashFile(files, rel);
		if (sha === null) return;
		shas[rel] = sha;
		if (Number(ctimeNs) / 1e6 < Date.now() - 2e3) hashes.set(rel, {
			version,
			sha
		});
	};
	await files.walk("", {
		ifUnlistable: "skip-names",
		maxEntries: null,
		maxDepth: null
	}, visit).catch((e) => {
		if (!(e instanceof SecureFSError) || e.code !== "not-found") throw e;
	});
	return shas;
}
/** One file's sha256; `null` when absent. */
async function hashFile(files, rel) {
	return await files.readStream(rel, async ({ chunks }) => {
		const digest = crypto.createHash("sha256");
		for await (const chunk of chunks) digest.update(chunk);
		return digest.digest("hex");
	}) ?? null;
}
/** `rel` as the folder lists it. A disk can find a file under other spellings too. */
async function pathOnDisk(files, rel) {
	let onDisk = "";
	for (const name of rel.split("/")) {
		const wanted = path.posix.join(onDisk, name);
		const spellings = [];
		if (await files.stat(wanted)) await files.walk(onDisk, {
			ifUnlistable: "skip-names",
			maxEntries: null,
			maxDepth: 1
		}, (entry) => {
			if (fold(entry.path) === fold(wanted)) spellings.push(entry.path);
		});
		onDisk = spellings.includes(wanted) ? wanted : spellings[0] ?? wanted;
	}
	return onDisk;
}
function lastSynced(store, rel) {
	const id = store.ids.get(rel);
	const sha = store.baseline.get(rel);
	return id !== void 0 && sha !== void 0 ? {
		id,
		content_sha256: sha
	} : void 0;
}
function reasonOf(e) {
	return e instanceof APIError && e.apiMessage || castToError(e).message;
}
// node_modules/@anthropic-ai/sdk/tools/agent-toolset/node.mjs
var _BashSession_process;
var _BashSession_savedOutput;
var _BashProcess_session;
var _BashProcess_closed;
var _SavedOutput_liveDirs;
var _SavedOutput_root;
var _SavedOutput_dir;
var _SavedOutput_pending;
var _Shell_ctx;
var _Shell_savedOutput;
var _Shell_process;
var _LineRangeCollector_instances;
var _LineRangeCollector_filePath;
var _LineRangeCollector_startLine;
var _LineRangeCollector_endLine;
var _LineRangeCollector_start;
var _LineRangeCollector_end;
var _LineRangeCollector_limit;
var _LineRangeCollector_line;
var _LineRangeCollector_collected;
var _LineRangeCollector_collectedBytes;
var _LineRangeCollector_collect;
var _LineRangeCollector_overLimitError;
var BASH_OUTPUT_LIMIT = 3e4;
var BASH_SAVED_OUTPUT_BYTES = 8388608;
var BASH_DEFAULT_PATH = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin";
var BASH_TIMEOUT_MS = 295e3;
var BASH_START_TIMEOUT_MS = 3e4;
var DEFAULT_MAX_FILE_BYTES = 262144;
var DEFAULT_MAX_READ_BYTES = 11e4;
var DEFAULT_MAX_IMAGE_BASE64_BYTES = 5242880;
var DEFAULT_MAX_PDF_BYTES = 20971520;
var MEDIA_EXTENSIONS = [
	".png",
	".jpg",
	".jpeg",
	".gif",
	".webp",
	".pdf"
];
var NEWLINE = Buffer.from("\n");
var GREP_OUTPUT_LIMIT = 102400;
var GREP_TIMEOUT_MS = 6e4;
var GREP_MAX_LINE_LENGTH = 2e3;
var GREP_BATCH_LINES = 1e3;
var GREP_MAX_SEARCHES = 4;
var GLOB_RESULT_LIMIT = 200;
var GLOB_PATTERN_LIMIT = 1e3;
var GLOB_UNSUPPORTED = "glob: patterns with forms such as @(a|b), {1..3}, [[:alpha:]] or [z-a] are not supported";
var WALK_MAX_DEPTH = 40;
var WALK_MAX_ENTRIES = 5e4;
var SKIPPED_WHEN_SEARCHING = /(^|\/)(\.git|node_modules)$/;
var ROOT_OPTIONS = { replacedFiles: "keep-permissions" };
/**
* A bash command exceeded its `timeoutMs`. Carries the timeout so a caller can
* tell it apart from an abort without matching on the message text.
*/
var BashTimeoutError = /* @__PURE__ */ (() => {
	/**
	* A bash command exceeded its `timeoutMs`. Carries the timeout so a caller can
	* tell it apart from an abort without matching on the message text.
	*/
	class BashTimeoutError extends AnthropicError {
		constructor(timeoutMs) {
			super(`bash command timed out after ${timeoutMs}ms`);
			this.timeoutMs = timeoutMs;
		}
	}
	/** @internal */
	BashTimeoutError._errorName = "BashTimeoutError";
	return BashTimeoutError;
})();
/**
* Throw when the deprecated {@link AgentToolContext.unrestrictedPaths} was
* passed at all. Nothing else reads that property.
*/
function rejectUnrestrictedPaths(value) {
	if (value === void 0) return;
	throw new AnthropicError("The `unrestrictedPaths` option you passed to the agent toolset (AgentToolContext) is no longer supported. The toolset's file tools (read, write, edit, glob, grep) are now always confined to the working directory plus the directories listed in `allowedRoots`. Remove `unrestrictedPaths` from your context; to let the file tools reach any other directory, add it to `allowedRoots`.");
}
/**
* Returns the `agent_toolset_20260401` implementations bound to `ctx`. The
* result is a plain array of `BetaRunnableTool`; filter or extend it before
* handing it to a tool runner:
*
* ```ts
* const tools = [...betaAgentToolset20260401(ctx), myCustomTool];
* const tools = betaAgentToolset20260401(ctx).filter((t) => t.name !== 'grep');
* ```
*
* Concurrency note: `client.beta.sessions.events.toolRunner` runs a session's
* tool calls one at a time, unless `maxConcurrentCalls` lets the calls of different
* session threads, or of a session with async tools, overlap.
* `client.beta.messages.toolRunner` starts a turn's `tool.run` calls
* without waiting for one another: together once the reply is complete or, when
* streaming, each as its call arrives. The toolset below is safe under either model —
* {@link betaBashTool} serializes its persistent shell internally and the FS
* tools are independent per call — but {@link betaEditTool}/{@link betaWriteTool}
* cannot synchronize concurrent writes to the *same* file across processes, so a
* multi-edit turn touching one path is still subject to inherent FS lost-update
* races. Custom tools that close over mutable state should do their own queueing.
*/
function betaAgentToolset20260401(ctx) {
	return [
		betaBashTool(ctx),
		betaReadTool(ctx),
		betaWriteTool(ctx),
		betaEditTool(ctx),
		betaGlobTool(ctx),
		betaGrepTool(ctx)
	];
}
/**
* Resolves `p` against `ctx.workdir`, follows every symlink, and rejects a result outside `ctx.workdir` and
* `ctx.allowedRoots`. Whoever opens the result looks it up again, and a symlink can have changed by then.
*/
var resolvePath = refusedBy("resolvePath", async (ctx, p) => {
	const real = await realPath(ctx, p);
	await locate(ctx, real);
	return real;
});
async function realPath(ctx, p) {
	const [real] = await resolveTrusted(path.resolve(ctx.workdir, p));
	return real;
}
/** The permitted directory that `p` is in, and the way from there. */
function locate(ctx, p) {
	rejectUnrestrictedPaths(ctx.unrestrictedPaths);
	return Root.locate(trusted([ctx.workdir, ...ctx.allowedRoots ?? []]), p, ROOT_OPTIONS);
}
async function locateReadable(ctx, p) {
	for (const dir of savedOutputDirs(ctx)) {
		const real = await realPath(ctx, p);
		if (`${real}${path.sep}`.startsWith(dir + path.sep)) return locate({ workdir: dir }, real);
	}
	return locate(ctx, p);
}
function trusted(dirs) {
	return dirs.map((dir) => TrustedPath.trust(dir));
}
/** Where the file system module refuses something, `tool` fails with its own name and the module's message. */
function refusedBy(tool, run) {
	return async (...args) => {
		try {
			return await run(...args);
		} catch (e) {
			if (!(e instanceof SecureFSError)) throw e;
			throw Object.assign(new ToolError(`${tool}: ${e.message}`), { cause: e });
		}
	};
}
var savedOutputDirsByContext = /* @__PURE__ */ new WeakMap();
/** Resolved once, when they are made, so that replacing one with a symlink gives no access to its target. */
function savedOutputDirs(ctx) {
	let dirs = savedOutputDirsByContext.get(ctx);
	if (!dirs) savedOutputDirsByContext.set(ctx, dirs = /* @__PURE__ */ new Set());
	return dirs;
}
/**
* A persistent /bin/bash process. State (cwd, env, background jobs) survives
* across exec() calls. Uses pipes rather than a PTY so input is never echoed.
* The shell and its jobs are killed when this process dies.
*/
var BashSession = /* @__PURE__ */ (() => {
	/**
	* A persistent /bin/bash process. State (cwd, env, background jobs) survives
	* across exec() calls. Uses pipes rather than a PTY so input is never echoed.
	* The shell and its jobs are killed when this process dies.
	*/
	class BashSession {
		constructor(dir, env) {
			_BashSession_process.set(this, void 0);
			_BashSession_savedOutput.set(this, new SavedOutput(/* @__PURE__ */ new Set()));
			__classPrivateFieldSet(this, _BashSession_process, new BashProcess(dir, env), "f");
		}
		/** Whether the underlying shell process has exited. */
		get closed() {
			return __classPrivateFieldGet(this, _BashSession_process, "f").closed;
		}
		/**
		* Runs `command`, for at most 295 seconds by default. A timeout or an abort kills the shell and its background jobs.
		* The output has no escape sequences or control characters. Over 30,000 characters it is cut, and ends with the path
		* of a file that has the rest. Rejects if the shell could not start.
		*/
		async exec(command, opts = {}) {
			const { timeoutMs = BASH_TIMEOUT_MS, signal } = opts;
			const { output, exitCode, timedOut } = await __classPrivateFieldGet(this, _BashSession_process, "f").run(command, {
				timeoutMs,
				signal,
				savedOutput: __classPrivateFieldGet(this, _BashSession_savedOutput, "f")
			});
			if (timedOut) throw new BashTimeoutError(timeoutMs);
			return {
				output,
				exitCode
			};
		}
		/** Kills the shell and its background jobs. */
		close() {
			__classPrivateFieldGet(this, _BashSession_process, "f").close();
			__classPrivateFieldGet(this, _BashSession_savedOutput, "f").remove();
		}
	}
	_BashSession_process = /* @__PURE__ */ new WeakMap(), _BashSession_savedOutput = /* @__PURE__ */ new WeakMap();
	return BashSession;
})();
var BASH_SETUP = "exec 10>&- 11>&-; { exec 30>&10 31>&11; } >/dev/null 2>&1; exec >/dev/null 2>&1";
var BashProcess = /* @__PURE__ */ (() => {
	class BashProcess {
		constructor(dir, env) {
			_BashProcess_session.set(this, void 0);
			_BashProcess_closed.set(this, false);
			this.started = startBash(dir, env);
			this.started.then((session) => __classPrivateFieldSet(this, _BashProcess_session, session, "f")).catch(() => __classPrivateFieldSet(this, _BashProcess_closed, true, "f"));
		}
		get closed() {
			return __classPrivateFieldGet(this, _BashProcess_closed, "f") || __classPrivateFieldGet(this, _BashProcess_session, "f")?.closed === true;
		}
		async run(command, opts) {
			const { timeoutMs, signal, savedOutput } = opts;
			const session = await this.started;
			try {
				const answer = await session.exchange((marker) => bashScript(command, marker), {
					maxBytes: BASH_SAVED_OUTPUT_BYTES,
					timeoutMs,
					signal: signal ?? void 0
				});
				const { stdout, stderr } = answer.truncated ? {
					stdout: answer.stdoutHead,
					stderr: answer.stderrHead
				} : answer;
				const exitCode = Number(answer.rest);
				return {
					output: await bashOutput({
						stdout,
						stderr,
						exitCode,
						cut: answer.truncated,
						savedOutput
					}),
					exitCode,
					timedOut: false
				};
			} catch (e) {
				if (!(e instanceof SecureProcessError)) throw e;
				if (__classPrivateFieldGet(this, _BashProcess_closed, "f") || e.code === "closed") throw new AnthropicError("bash session terminated", { cause: e });
				if (e.code === "aborted") throw e.cause;
				if (e.code === "invalid-argument") throw new AnthropicError(e.message, { cause: e });
				const timedOut = e.code === "timed-out";
				const exitCode = e.exitCode ?? -1;
				const stderr = e.stderr + (timedOut ? `\ncommand timed out after ${timeoutMs / 1e3}s\n` : "");
				return {
					output: await bashOutput({
						stdout: e.output,
						stderr,
						exitCode,
						cut: false,
						savedOutput
					}),
					exitCode,
					timedOut
				};
			}
		}
		/** Never rejects. */
		async close() {
			__classPrivateFieldSet(this, _BashProcess_closed, true, "f");
			await (__classPrivateFieldGet(this, _BashProcess_session, "f") ?? await this.started.catch(() => void 0))?.close();
		}
	}
	_BashProcess_session = /* @__PURE__ */ new WeakMap(), _BashProcess_closed = /* @__PURE__ */ new WeakMap();
	return BashProcess;
})();
/** `env` replaces the environment of this process, which is otherwise passed on without its credentials. */
async function startBash(dir, env) {
	try {
		const bash = await Programs.notInside([]).at("/bin/bash");
		const add = {
			PS1: "",
			PS2: "",
			TERM: "dumb",
			HISTFILE: "",
			PWD: path.resolve(dir)
		};
		const given = Object.entries(env ?? {}).filter((entry) => entry[1] !== void 0);
		const credentials = Object.keys(process.env).filter((name) => /^ANTHROPIC_/i.test(name));
		const session = await Session.start(bash, args`--noprofile --norc`, {
			cwd: TrustedPath.trust(dir),
			env: env ? {
				kind: "exactly",
				vars: {
					PATH: BASH_DEFAULT_PATH,
					...Object.fromEntries(given),
					...add
				}
			} : {
				kind: "host-without",
				names: credentials,
				add
			}
		});
		await session.exchange((marker) => `${BASH_SETUP}; ${bashReport(marker, "0")}\n`, {
			maxBytes: 0,
			timeoutMs: BASH_START_TIMEOUT_MS
		});
		return session;
	} catch (e) {
		throw new AnthropicError(`could not start /bin/bash in ${dir}`, { cause: e });
	}
}
function bashScript(command, marker) {
	return `${`${`\\builtin unset __ant_status; { \\builtin eval '{ :\n${command.replace(/'/g, `'\\''`)}\n\n}\n__ant_status=$?'; }`} </dev/null >&30 2>&31; ! \\builtin : "\${__ant_status=$?}"`}\n__ant_status=\${__ant_status-$?} && ${bashReport(marker, "\"$__ant_status\"")} || \\builtin exit\n`;
}
function bashReport(marker, status) {
	const report = `\\builtin printf '%s%s%d\\n' ${marker.slice(0, 8)} ${marker.slice(8)} ${status}`;
	return `${report} >&31 && ${report} >&30`;
}
async function bashOutput(opts) {
	const { stdout, stderr, exitCode, savedOutput } = opts;
	const [first, second] = exitCode === 0 ? [stdout, stderr] : [stderr, stdout];
	const whole = first + (stderr && "\n") + second;
	const cut = opts.cut || Buffer.byteLength(whole) >= BASH_SAVED_OUTPUT_BYTES;
	if (!cut && whole.length <= BASH_OUTPUT_LIMIT) return whole.replace(/\n+$/, "");
	const kept = whole.slice(0, BASH_OUTPUT_LIMIT).replace(/[\ud800-\udbff]$/, "");
	let cutLines = 1;
	for (let at = whole.indexOf("\n", kept.length); at >= 0; at = whole.indexOf("\n", at + 1)) cutLines++;
	const saved = await savedOutput.replace(whole, cut);
	return `${kept}\n\n... [${cut ? "at least " : ""}${cutLines} lines truncated] ${saved}...`;
}
var SavedOutput = /* @__PURE__ */ (() => {
	class SavedOutput {
		constructor(liveDirs) {
			_SavedOutput_liveDirs.set(this, void 0);
			_SavedOutput_root.set(this, void 0);
			_SavedOutput_dir.set(this, "");
			_SavedOutput_pending.set(this, Promise.resolve());
			__classPrivateFieldSet(this, _SavedOutput_liveDirs, liveDirs, "f");
		}
		/** Resolves with the sentence that names the file, which is empty if it could not be written. */
		replace(text, cut) {
			const saved = this.remove().then(async () => {
				const tmp = Root.at(TrustedPath.trust(os.tmpdir()), ROOT_OPTIONS);
				__classPrivateFieldSet(this, _SavedOutput_root, await tmp.createRoot(`bash-output-${crypto.randomUUID()}`), "f");
				__classPrivateFieldSet(this, _SavedOutput_dir, (await __classPrivateFieldGet(this, _SavedOutput_root, "f").pathForSubprocess("")).value, "f");
				__classPrivateFieldGet(this, _SavedOutput_liveDirs, "f").add(__classPrivateFieldGet(this, _SavedOutput_dir, "f"));
				const file = `${crypto.randomUUID()}.txt`;
				const bytes = Buffer.alloc(Math.min(Buffer.byteLength(text), BASH_SAVED_OUTPUT_BYTES));
				await __classPrivateFieldGet(this, _SavedOutput_root, "f").write(file, bytes.subarray(0, bytes.write(text)), { ifExists: "refuse" });
				return `${cut ? `First 8 MiB of output` : "Full output"} saved to: ${path.join(__classPrivateFieldGet(this, _SavedOutput_dir, "f"), file)} — use read with view_range to read specific portions. `;
			});
			__classPrivateFieldSet(this, _SavedOutput_pending, saved.catch(() => {}), "f");
			return saved.catch(() => this.remove().then(() => ""));
		}
		remove() {
			const removed = __classPrivateFieldGet(this, _SavedOutput_pending, "f").then(async () => {
				__classPrivateFieldGet(this, _SavedOutput_liveDirs, "f").delete(__classPrivateFieldGet(this, _SavedOutput_dir, "f"));
				await __classPrivateFieldGet(this, _SavedOutput_root, "f")?.destroy().catch(() => {});
				__classPrivateFieldSet(this, _SavedOutput_root, void 0, "f");
			});
			return __classPrivateFieldSet(this, _SavedOutput_pending, removed, "f");
		}
	}
	_SavedOutput_liveDirs = /* @__PURE__ */ new WeakMap(), _SavedOutput_root = /* @__PURE__ */ new WeakMap(), _SavedOutput_dir = /* @__PURE__ */ new WeakMap(), _SavedOutput_pending = /* @__PURE__ */ new WeakMap();
	return SavedOutput;
})();
/**
* Runs commands in a persistent shell, each for at most 295 seconds. Once the shell has ended, every call is
* refused until one passes `restart`.
*/
function betaBashTool(ctx) {
	rejectUnrestrictedPaths(ctx.unrestrictedPaths);
	const shells = /* @__PURE__ */ new Map();
	const shellOf = (thread) => {
		let shell = shells.get(thread?.key);
		if (!shell) shells.set(thread?.key, shell = new Shell(ctx));
		thread?.signal.addEventListener("abort", shell.kill, { once: true });
		return shell;
	};
	return betaTool({
		name: "bash",
		description: "Run a bash command in a persistent shell. State (cwd, env vars) persists across calls.",
		inputSchema: {
			type: "object",
			properties: {
				command: {
					type: "string",
					description: "The command to run"
				},
				restart: {
					type: "boolean",
					description: "Restart the persistent shell before running"
				},
				timeout_ms: {
					type: "integer",
					description: "Per-call timeout in milliseconds"
				}
			}
		},
		run: async ({ command, restart, timeout_ms }, context) => {
			const shell = shellOf(context?._sessionThread);
			const prev = shell.tail;
			const gate = promiseWithResolvers();
			shell.tail = gate.promise;
			try {
				await prev;
			} catch {}
			try {
				context?.signal?.throwIfAborted();
				if (restart) await shell.restart();
				if (!command) {
					if (restart) return "bash session restarted";
					throw new ToolError("bash: command is required");
				}
				const timeoutMs = timeout_ms && timeout_ms > 0 ? Math.min(timeout_ms, BASH_TIMEOUT_MS) : BASH_TIMEOUT_MS;
				return await shell.run(command, timeoutMs, context?.signal);
			} catch (e) {
				if (e instanceof ToolError) throw e;
				throw new ToolError(`bash: ${e instanceof Error ? e.message : String(e)}`);
			} finally {
				gate.resolve();
			}
		},
		close: async () => {
			const killed = [...shells.values()].map((shell) => shell.kill());
			shells.delete(void 0);
			await Promise.all(killed);
		}
	});
}
var BASH_HOW_TO_RESTART = "Call bash with restart set to true to start a new one. It starts in the original working directory, without the old shell's variables, activated environments and background jobs.";
var BASH_SHELL_GONE = `[The shell is gone. ${BASH_HOW_TO_RESTART}]`;
var BASH_COMMAND_NOT_RUN = `[This command did not run, because the shell is gone. ${BASH_HOW_TO_RESTART}]`;
var Shell = /* @__PURE__ */ (() => {
	class Shell {
		constructor(ctx) {
			/** Each call waits for it, so that a restart can't end another call's command. */
			this.tail = Promise.resolve();
			_Shell_ctx.set(this, void 0);
			_Shell_savedOutput.set(this, void 0);
			_Shell_process.set(this, void 0);
			this.kill = async () => {
				await Promise.all([__classPrivateFieldGet(this, _Shell_process, "f")?.close(), __classPrivateFieldGet(this, _Shell_savedOutput, "f").remove()]);
			};
			__classPrivateFieldSet(this, _Shell_ctx, ctx, "f");
			__classPrivateFieldSet(this, _Shell_savedOutput, new SavedOutput(savedOutputDirs(ctx)), "f");
		}
		async run(command, timeoutMs, signal) {
			const bash = __classPrivateFieldSet(this, _Shell_process, __classPrivateFieldGet(this, _Shell_process, "f") ?? new BashProcess(__classPrivateFieldGet(this, _Shell_ctx, "f").workdir, __classPrivateFieldGet(this, _Shell_ctx, "f").env), "f");
			await bash.started.catch((e) => {
				__classPrivateFieldSet(this, _Shell_process, void 0, "f");
				throw e;
			});
			if (bash.closed) throw new ToolError(BASH_COMMAND_NOT_RUN);
			const savedOutput = __classPrivateFieldGet(this, _Shell_savedOutput, "f");
			const { output, exitCode } = await bash.run(command, {
				timeoutMs,
				signal,
				savedOutput
			});
			let text = bash.closed ? `${output || "(no output)"}\n${BASH_SHELL_GONE}` : output;
			const note = await __classPrivateFieldGet(this, _Shell_ctx, "f")._saveMemoryFiles?.(signal);
			if (note) text = `${text || "(no output)"}\n${note}`;
			if (exitCode !== 0) throw new ToolError(text || "(no output)");
			return text;
		}
		async restart() {
			await this.kill();
			__classPrivateFieldSet(this, _Shell_process, void 0, "f");
		}
	}
	_Shell_ctx = /* @__PURE__ */ new WeakMap(), _Shell_savedOutput = /* @__PURE__ */ new WeakMap(), _Shell_process = /* @__PURE__ */ new WeakMap();
	return Shell;
})();
function betaReadTool(ctx) {
	rejectUnrestrictedPaths(ctx.unrestrictedPaths);
	return betaTool({
		name: "read",
		description: "Read a UTF-8 text, image, or PDF file relative to the workdir.",
		inputSchema: {
			type: "object",
			properties: {
				file_path: { type: "string" },
				view_range: {
					type: "array",
					items: { type: "integer" },
					description: "[start_line, end_line] 1-indexed inclusive"
				}
			},
			required: ["file_path"]
		},
		run: refusedBy("read", async ({ file_path, view_range }) => {
			if (!file_path) throw new ToolError("read: file_path is required");
			const { root, path: rel } = await locateReadable(ctx, file_path);
			if (view_range?.length && view_range.length !== 2) throw new ToolError("read: view_range must be [start_line, end_line]");
			const mediaType = await sniffMediaType(root, rel, file_path);
			const size = (await root.stat(rel))?.size ?? 0;
			if (mediaType) {
				if (view_range?.length) throw new ToolError("read: view_range is not supported for image/PDF files");
				return await readMedia(root, rel, file_path, size, mediaType, ctx);
			}
			const { maxFileBytes: limit = DEFAULT_MAX_READ_BYTES } = ctx;
			if (limit !== null && size > limit) {
				if (!view_range?.length) throw new ToolError(`read: ${file_path} is ${size} bytes, exceeds ${limit}-byte limit. Use the view_range parameter to read specific line ranges, e.g. view_range: [1, 500].`);
				const [startLine, endLine] = view_range;
				return await readRangeStreaming(root, rel, file_path, startLine, endLine, limit);
			}
			const data = decodeUtf8(await readBytes(root, rel, limit), file_path);
			if (!view_range?.length) return data;
			const [startLine, endLine] = view_range;
			const lines = data.split("\n");
			const start = Math.max(0, startLine - 1);
			const end = endLine > 0 ? endLine : lines.length;
			return lines.slice(start, end).join("\n");
		})
	});
}
async function readBytes(root, rel, maxBytes) {
	const bytes = await root.read(rel, { maxBytes });
	if (!bytes) throw new SecureFSError("not-found", rel);
	return Buffer.from(bytes);
}
async function readMedia(root, rel, filePath, size, mediaType, ctx) {
	const { maxImageBase64Bytes = DEFAULT_MAX_IMAGE_BASE64_BYTES, maxPdfBytes = DEFAULT_MAX_PDF_BYTES, maxFileBytes } = ctx;
	const maxImageBytes = Math.floor((maxImageBase64Bytes ?? 1e400) / 4) * 3;
	const limit = Math.min(mediaType === "application/pdf" ? maxPdfBytes ?? 1e400 : maxImageBytes, maxFileBytes ?? 1e400);
	if (size > limit) throw new ToolError(`read: ${filePath} is ${size} bytes, exceeds ${limit}-byte limit for image/PDF files.`);
	const data = (await readBytes(root, rel, limit)).toString("base64");
	return mediaType === "application/pdf" ? [{
		type: "document",
		source: {
			type: "base64",
			media_type: mediaType,
			data
		}
	}] : [{
		type: "image",
		source: {
			type: "base64",
			media_type: mediaType,
			data
		}
	}];
}
async function sniffMediaType(root, rel, filePath) {
	const { value: real } = await root.pathForSubprocess(rel);
	if (![filePath, real].map((name) => path.extname(name).toLowerCase()).some((extension) => MEDIA_EXTENSIONS.includes(extension))) return void 0;
	const head = await root.readStream(rel, async ({ chunks }) => {
		for await (const chunk of chunks) return Buffer.from(chunk).toString("latin1", 0, 12);
		return "";
	}) ?? "";
	if (head.startsWith("PNG\r\n\n")) return "image/png";
	if (head.startsWith("ÿØÿ")) return "image/jpeg";
	if (head.startsWith("GIF87a") || head.startsWith("GIF89a")) return "image/gif";
	if (head.startsWith("RIFF") && head.startsWith("WEBP", 8)) return "image/webp";
	if (head.startsWith("%PDF-")) return "application/pdf";
}
function decodeUtf8(bytes, filePath) {
	if (!buffer.isUtf8(bytes)) throw new ToolError(`read: ${filePath}: not valid UTF-8 text (binary files are only supported for image/PDF extensions)`);
	return bytes.toString("utf8");
}
/** Returns lines `[startLine, endLine]` of the file at `rel`, capping the selected bytes at `limit`. */
async function readRangeStreaming(root, rel, filePath, startLine, endLine, limit) {
	const lines = new LineRangeCollector(filePath, startLine, endLine, limit);
	if (lines.rangeIsEmpty()) return "";
	return await root.readStream(rel, async ({ chunks }) => {
		for await (const chunk of chunks) {
			lines.collectFrom(chunk);
			if (lines.rangeIsCollected()) break;
		}
		return lines.text();
	}) ?? "";
}
var LineRangeCollector = /* @__PURE__ */ (() => {
	/** Collects the bytes of lines `[startLine, endLine]` from consecutive file chunks, capped at `limit`. */
	class LineRangeCollector {
		constructor(filePath, startLine, endLine, limit) {
			_LineRangeCollector_instances.add(this);
			_LineRangeCollector_filePath.set(this, void 0);
			_LineRangeCollector_startLine.set(this, void 0);
			_LineRangeCollector_endLine.set(this, void 0);
			_LineRangeCollector_start.set(this, void 0);
			_LineRangeCollector_end.set(this, void 0);
			_LineRangeCollector_limit.set(this, void 0);
			_LineRangeCollector_line.set(this, 0);
			_LineRangeCollector_collected.set(this, []);
			_LineRangeCollector_collectedBytes.set(this, 0);
			__classPrivateFieldSet(this, _LineRangeCollector_filePath, filePath, "f");
			__classPrivateFieldSet(this, _LineRangeCollector_startLine, startLine, "f");
			__classPrivateFieldSet(this, _LineRangeCollector_endLine, endLine, "f");
			__classPrivateFieldSet(this, _LineRangeCollector_start, Math.max(0, startLine - 1), "f");
			__classPrivateFieldSet(this, _LineRangeCollector_end, endLine > 0 ? endLine : 1e400, "f");
			__classPrivateFieldSet(this, _LineRangeCollector_limit, limit, "f");
		}
		rangeIsEmpty() {
			return __classPrivateFieldGet(this, _LineRangeCollector_end, "f") <= __classPrivateFieldGet(this, _LineRangeCollector_start, "f");
		}
		rangeIsCollected() {
			return __classPrivateFieldGet(this, _LineRangeCollector_line, "f") >= __classPrivateFieldGet(this, _LineRangeCollector_end, "f");
		}
		collectFrom(chunk) {
			var _a;
			let lineStart = 0;
			while (lineStart < chunk.length && !this.rangeIsCollected()) {
				const newline = chunk.indexOf(10, lineStart);
				const lineEnd = newline < 0 ? chunk.length : newline;
				if (__classPrivateFieldGet(this, _LineRangeCollector_line, "f") >= __classPrivateFieldGet(this, _LineRangeCollector_start, "f")) __classPrivateFieldGet(this, _LineRangeCollector_instances, "m", _LineRangeCollector_collect).call(this, chunk.subarray(lineStart, lineEnd), newline >= 0);
				if (newline < 0) break;
				__classPrivateFieldSet(this, _LineRangeCollector_line, (_a = __classPrivateFieldGet(this, _LineRangeCollector_line, "f"), _a++, _a), "f");
				lineStart = newline + 1;
			}
		}
		text() {
			return decodeUtf8(Buffer.concat(__classPrivateFieldGet(this, _LineRangeCollector_collected, "f"), __classPrivateFieldGet(this, _LineRangeCollector_collectedBytes, "f")), __classPrivateFieldGet(this, _LineRangeCollector_filePath, "f"));
		}
	}
	_LineRangeCollector_filePath = /* @__PURE__ */ new WeakMap(), _LineRangeCollector_startLine = /* @__PURE__ */ new WeakMap(), _LineRangeCollector_endLine = /* @__PURE__ */ new WeakMap(), _LineRangeCollector_start = /* @__PURE__ */ new WeakMap(), _LineRangeCollector_end = /* @__PURE__ */ new WeakMap(), _LineRangeCollector_limit = /* @__PURE__ */ new WeakMap(), _LineRangeCollector_line = /* @__PURE__ */ new WeakMap(), _LineRangeCollector_collected = /* @__PURE__ */ new WeakMap(), _LineRangeCollector_collectedBytes = /* @__PURE__ */ new WeakMap(), _LineRangeCollector_instances = /* @__PURE__ */ new WeakSet(), _LineRangeCollector_collect = function _LineRangeCollector_collect(lineBytes, newlineTerminated) {
		__classPrivateFieldGet(this, _LineRangeCollector_collected, "f").push(lineBytes);
		__classPrivateFieldSet(this, _LineRangeCollector_collectedBytes, __classPrivateFieldGet(this, _LineRangeCollector_collectedBytes, "f") + lineBytes.length, "f");
		if (newlineTerminated && __classPrivateFieldGet(this, _LineRangeCollector_line, "f") + 1 < __classPrivateFieldGet(this, _LineRangeCollector_end, "f")) {
			__classPrivateFieldGet(this, _LineRangeCollector_collected, "f").push(NEWLINE);
			__classPrivateFieldSet(this, _LineRangeCollector_collectedBytes, __classPrivateFieldGet(this, _LineRangeCollector_collectedBytes, "f") + NEWLINE.length, "f");
		}
		if (__classPrivateFieldGet(this, _LineRangeCollector_collectedBytes, "f") > __classPrivateFieldGet(this, _LineRangeCollector_limit, "f")) throw __classPrivateFieldGet(this, _LineRangeCollector_instances, "m", _LineRangeCollector_overLimitError).call(this);
	}, _LineRangeCollector_overLimitError = function _LineRangeCollector_overLimitError() {
		if (__classPrivateFieldGet(this, _LineRangeCollector_end, "f") - __classPrivateFieldGet(this, _LineRangeCollector_start, "f") === 1) return new ToolError(`read: line ${__classPrivateFieldGet(this, _LineRangeCollector_start, "f") + 1} of ${__classPrivateFieldGet(this, _LineRangeCollector_filePath, "f")} alone exceeds ${__classPrivateFieldGet(this, _LineRangeCollector_limit, "f")}-byte limit. The read tool cannot return part of a line, so view_range cannot narrow this further.`);
		return new ToolError(`read: view_range [${__classPrivateFieldGet(this, _LineRangeCollector_startLine, "f")}, ${__classPrivateFieldGet(this, _LineRangeCollector_endLine, "f")}] of ${__classPrivateFieldGet(this, _LineRangeCollector_filePath, "f")} exceeds ${__classPrivateFieldGet(this, _LineRangeCollector_limit, "f")}-byte limit. Narrow the view_range to read a smaller portion.`);
	};
	return LineRangeCollector;
})();
function betaWriteTool(ctx) {
	rejectUnrestrictedPaths(ctx.unrestrictedPaths);
	return betaTool({
		name: "write",
		description: "Write a UTF-8 text file relative to the workdir, creating parent directories as needed.",
		inputSchema: {
			type: "object",
			properties: {
				file_path: { type: "string" },
				content: { type: "string" }
			},
			required: ["file_path", "content"]
		},
		run: refusedBy("write", async ({ file_path, content }, context) => {
			if (!file_path) throw new ToolError("write: file_path is required");
			await Root.ensure(TrustedPath.trust(ctx.workdir), ROOT_OPTIONS);
			await writeText("write", ctx, file_path, content ?? "", { signal: context?.signal });
			return `wrote ${Buffer.byteLength(content ?? "")} bytes to ${file_path}`;
		})
	});
}
async function writeText(tool, ctx, filePath, content, opts) {
	const { root, path: rel } = await locate(ctx, filePath);
	const readOnly = trusted([...ctx.readOnlyRoots ?? [], ...savedOutputDirs(ctx)]);
	if (ctx._writeMemoryFile) {
		const real = await realPath(ctx, filePath);
		const isReadOnly = await insideAny(readOnly);
		try {
			if (!isReadOnly(real) && await ctx._writeMemoryFile(real, content, opts)) return;
		} catch (e) {
			throw e instanceof ToolError ? new ToolError(`${tool}: ${filePath}: ${e.message}`) : e;
		}
	}
	await root.withReadOnly(readOnly).write(rel, content, { ifExists: "replace" });
}
function betaEditTool(ctx) {
	rejectUnrestrictedPaths(ctx.unrestrictedPaths);
	return betaTool({
		name: "edit",
		description: "Replace old_string with new_string in a file. old_string must be unique unless replace_all.",
		inputSchema: {
			type: "object",
			properties: {
				file_path: { type: "string" },
				old_string: { type: "string" },
				new_string: { type: "string" },
				replace_all: { type: "boolean" }
			},
			required: [
				"file_path",
				"old_string",
				"new_string"
			]
		},
		run: refusedBy("edit", async ({ file_path, old_string, new_string, replace_all }, context) => {
			if (!file_path) throw new ToolError("edit: file_path is required");
			if (!old_string) throw new ToolError("edit: old_string is required");
			const { root, path: rel } = await locate(ctx, file_path);
			const { maxFileBytes: limit = DEFAULT_MAX_FILE_BYTES } = ctx;
			const bytes = await readBytes(root, rel, limit).catch((e) => {
				if (e.code !== "too-large") throw e;
				throw new ToolError(`edit: ${file_path} exceeds ${limit}-byte limit. The edit tool loads the whole file and cannot modify a file this large.`);
			});
			if (!buffer.isUtf8(bytes)) throw new ToolError(`edit: ${file_path}: not valid UTF-8 text (cannot edit binary files)`);
			const data = bytes.toString("utf8");
			const count = data.split(old_string).length - 1;
			if (count === 0) throw new ToolError(`edit: old_string not found in ${file_path}`);
			if (replace_all && count > 1 && limit !== null) {
				const size = Buffer.byteLength(data) + count * (Buffer.byteLength(new_string) - Buffer.byteLength(old_string));
				if (size > limit) throw new ToolError(`edit: ${count} replacements would make ${file_path} ${size} bytes, exceeds ${limit}-byte limit.`);
			}
			let updated;
			if (replace_all) updated = data.split(old_string).join(new_string);
			else {
				if (count > 1) throw new ToolError(`edit: old_string appears ${count} times in ${file_path} (must be unique)`);
				updated = data.replace(old_string, () => new_string);
			}
			await writeText("edit", ctx, file_path, updated, {
				replacing: data,
				signal: context?.signal
			});
			return `edited ${file_path} (${replace_all ? count : 1} replacement(s))`;
		})
	});
}
function betaGlobTool(ctx) {
	rejectUnrestrictedPaths(ctx.unrestrictedPaths);
	return betaTool({
		name: "glob",
		description: "Match files under the workdir against a glob pattern. Results are mtime-sorted, newest first.",
		inputSchema: {
			type: "object",
			properties: {
				pattern: { type: "string" },
				path: {
					type: "string",
					description: "Directory to search in. Defaults to the workdir."
				}
			},
			required: ["pattern"]
		},
		run: refusedBy("glob", async ({ pattern, path: searchPath }) => {
			if (!pattern) throw new ToolError("glob: pattern is required");
			if (path.isAbsolute(pattern)) throw new ToolError("glob: absolute pattern not permitted; pass a relative pattern (and optionally path)");
			if (pattern.split(/[\\/{},]/).includes("..")) throw new ToolError("glob: \"..\" is not permitted in the pattern");
			const { root, path: rel } = await locate(ctx, searchPath || ".");
			const { value: real } = await root.pathForSubprocess(rel);
			const top = searchPath ? real : path.resolve(ctx.workdir);
			const normalized = path.posix.normalize(pattern.replaceAll("\\", "/"));
			const [named] = normalized.match(/^([^*?[{(/]+\/)*/);
			const patterns = parseGlob(normalized.slice(named.length));
			const dir = path.posix.join(rel, named);
			if ((await root.stat(dir))?.kind !== "dir") return "no matches";
			const matches = [];
			const limits = {
				ifUnlistable: "skip",
				maxEntries: null,
				maxDepth: WALK_MAX_DEPTH
			};
			await root.walk(dir, limits, (entry) => {
				if (SKIPPED_WHEN_SEARCHING.test(entry.path)) return "skip";
				const file = path.posix.relative(dir, entry.path);
				const partsLeft = patterns.flatMap((parts) => unmatchedParts(parts, file.split("/")));
				if (entry.kind === "file" && partsLeft.includes(0)) matches.push({
					path: path.join(top, named, file),
					mtimeNs: entry.mtimeNs
				});
				if (matches.length === WALK_MAX_ENTRIES) return "stop";
				return partsLeft.some((count) => count > 0) ? void 0 : "skip";
			});
			if (matches.length === 0) return "no matches";
			matches.sort((a, b) => Number(b.mtimeNs - a.mtimeNs));
			return matches.slice(0, GLOB_RESULT_LIMIT).map((m) => m.path).join("\n");
		})
	});
}
/** More than one if the pattern has braces. */
function parseGlob(pattern) {
	if (/[@+?!]\(|\{[^{},.]+\.\.[^{},]+\}|\[:\w+:\]/.test(pattern)) throw new ToolError(GLOB_UNSUPPORTED);
	const patterns = /* @__PURE__ */ new Set([pattern]);
	for (const p of patterns) {
		if (p.length > GLOB_PATTERN_LIMIT || patterns.size > GLOB_PATTERN_LIMIT) throw new ToolError(`glob: the pattern has more than ${GLOB_PATTERN_LIMIT} characters or alternatives`);
		const [braces] = p.match(/\{[^{},]*,[^{}]*\}/) ?? [];
		if (!braces) continue;
		patterns.delete(p);
		for (const item of braces.slice(1, -1).split(",")) patterns.add(p.replace(braces, () => item));
	}
	return [...patterns].map((p) => path.posix.normalize(`./${p}`).replace(/(^|\/)\*\*$/, "$&/*").split("/").map((part) => part === "**" ? part : nameRegExp(part)));
}
function nameRegExp(glob) {
	const escape = (text) => text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
	const [first, ...rest] = glob.split(/\*+/).map((text) => text.replace(/\[([!^]?)([^\]]+)\]|./gsu, (char, not, set) => set ? `[${not && "^"}${escape(set)}]` : char === "?" ? "." : escape(char)));
	const stars = rest.map((text, i) => i < rest.length - 1 ? `(?=(.*?${text}))\\${i + 1}` : `.*${text}`);
	const start = /^[*?[]/.test(glob) ? "^(?!\\.)" : "^";
	const flags = ["darwin", "win32"].includes(process.platform) ? "isu" : "su";
	try {
		return new RegExp(start + first + stars.join("") + "$", flags);
	} catch {
		throw new ToolError(GLOB_UNSUPPORTED);
	}
}
/** For each prefix of the pattern that matches the names, how many of its parts are left. */
function unmatchedParts(parts, names) {
	let lengths = /* @__PURE__ */ new Set([0]);
	for (const name of names) {
		const next = /* @__PURE__ */ new Set();
		for (const length of lengths) {
			const part = parts[length];
			if (part === "**") {
				lengths.add(length + 1);
				if (!name.startsWith(".")) next.add(length);
			} else if (part?.test(name)) next.add(length + 1);
		}
		lengths = next;
	}
	return [...lengths].map((length) => parts.length - length);
}
/**
* Searches with the first `rg` on `PATH` that neither is in `workdir` or `allowedRoots` nor is reached through a
* symlink there, or with a built-in search when there is none. `rg` runs for at most 60 seconds, and of the variables
* of the process it gets only the locale, `TZ` and `TMPDIR`.
*/
function betaGrepTool(ctx) {
	rejectUnrestrictedPaths(ctx.unrestrictedPaths);
	return betaTool({
		name: "grep",
		description: "Search file contents for a regex. Uses ripgrep if available, otherwise a built-in walker.",
		inputSchema: {
			type: "object",
			properties: {
				pattern: { type: "string" },
				path: { type: "string" }
			},
			required: ["pattern"]
		},
		run: refusedBy("grep", async ({ pattern, path: p }, context) => {
			if (!pattern) throw new ToolError("grep: pattern is required");
			const { root, path: rel } = await locateReadable(ctx, p || ".");
			const searchPath = p ? (await root.pathForSubprocess(rel)).value : path.resolve(ctx.workdir);
			const writable = trusted([ctx.workdir, ...ctx.allowedRoots ?? []]);
			const rg = await Programs.notInside(writable).find("rg").catch(() => void 0);
			return (rg && await runRipgrep(rg, pattern, searchPath, context?.signal)) ?? runWalkGrep(pattern, root, rel, searchPath, context?.signal);
		})
	});
}
/** Nothing if `rg` is a script that cannot find its program, such as a version manager's. */
async function runRipgrep(rg, pattern, searchPath, signal) {
	pattern = pattern.replace(/^=/, "[=]");
	try {
		const result = await run(rg, args`--no-config -n --no-heading --regexp=${pattern} -- ${searchPath}`, {
			cwd: TrustedPath.trust("/"),
			timeoutMs: GREP_TIMEOUT_MS,
			maxBytes: GREP_OUTPUT_LIMIT,
			exits: {
				0: "matches",
				1: "no matches",
				126: "not found",
				127: "not found"
			},
			signal: signal ?? void 0
		});
		if (result.exit === "not found") return void 0;
		if (result.exit === "truncated") return result.head + `\n[output truncated at ${GREP_OUTPUT_LIMIT} bytes]`;
		return result.exit === "matches" ? result.stdout : result.exit;
	} catch (e) {
		throw e instanceof SecureProcessError ? new ToolError(`grep: ${e.message}\n${e.stderr}${e.output}`.trimEnd()) : e;
	}
}
var grepSlots = new AsyncQueue();
for (let i = 0; i < GREP_MAX_SEARCHES; i++) grepSlots.push();
async function runWalkGrep(pattern, root, rel, searchPath, signal) {
	let re;
	try {
		re = new RegExp(pattern);
	} catch (e) {
		throw new ToolError(`grep: invalid regex: ${e instanceof Error ? e.message : String(e)}`);
	}
	if (signal?.aborted) throw new ToolError("grep: aborted");
	const { done } = await grepSlots.next(signal ?? void 0);
	if (done) throw new ToolError("grep: aborted");
	const hits = [];
	let budget = GREP_OUTPUT_LIMIT;
	const push = (line) => {
		budget -= line.length + 1;
		if (budget < 0) {
			hits.push(`[output truncated at ${GREP_OUTPUT_LIMIT} bytes]`);
			return false;
		}
		hits.push(line);
		return true;
	};
	const stop = new AbortController();
	const unlink = linkAbort(signal, stop);
	const timer = setTimeout(() => stop.abort(), GREP_TIMEOUT_MS);
	const match = lineMatcher(re, stop.signal);
	const grepPath = async (file) => {
		const shown = path.join(searchPath, path.posix.relative(rel, file));
		return await root.readStream(file, ({ chunks }) => grepFile(stream.Readable.from(chunks), shown, match, push, stop.signal)).catch((e) => {
			if (!(e instanceof SecureFSError)) throw e;
		}) ?? true;
	};
	const search = async () => {
		if ((await root.stat(rel))?.kind === "file") return grepPath(rel);
		let remaining = WALK_MAX_ENTRIES;
		const limits = {
			ifUnlistable: "skip",
			maxEntries: null,
			maxDepth: WALK_MAX_DEPTH
		};
		return root.walk(rel, limits, async (entry) => {
			if (SKIPPED_WHEN_SEARCHING.test(entry.path)) return "skip";
			if (remaining-- <= 0 || stop.signal.aborted) return "stop";
			return entry.kind === "file" && !await grepPath(entry.path) ? "stop" : void 0;
		});
	};
	try {
		await Promise.race([search(), events.once(stop.signal, "abort")]);
		if (signal?.aborted) throw new ToolError("grep: aborted");
		if (stop.signal.aborted) {
			if (hits.length === 0) throw new ToolError(`grep: timed out after ${GREP_TIMEOUT_MS / 1e3}s`);
			hits.push(`[the search was cut short after ${GREP_TIMEOUT_MS} ms]`);
		}
	} finally {
		clearTimeout(timer);
		unlink();
		stop.abort();
		grepSlots.push();
	}
	if (hits.length === 0) return "no matches";
	return hits.join("\n");
}
async function grepFile(stream, file, match, push, signal) {
	stream.on("error", () => {});
	const rl = readline.createInterface({
		input: stream,
		crlfDelay: 1e400,
		signal
	});
	stream.on("data", (chunk) => {
		if (chunk.includes("\0")) rl.close();
	});
	try {
		for await (const { numbers, lines } of lineBatches(rl)) {
			const matched = await match(lines);
			for (const [i, line] of lines.entries()) if (matched[i] && !push(`${file}:${numbers[i]}:${line}`)) return false;
			if (matched.length < lines.length) break;
		}
	} finally {
		rl.close();
		stream.destroy();
	}
	return true;
}
async function* lineBatches(input) {
	let i = 0;
	let numbers = [];
	let lines = [];
	try {
		for await (const line of input) {
			i++;
			if (line.length > GREP_MAX_LINE_LENGTH) continue;
			numbers.push(i);
			if (lines.push(line) < GREP_BATCH_LINES) continue;
			yield {
				numbers,
				lines
			};
			numbers = [];
			lines = [];
		}
	} catch {}
	if (lines.length > 0) yield {
		numbers,
		lines
	};
}
/**
* Matches lines on a worker thread, which leaves this one free and can be terminated while a regex backtracks.
* Where no worker can start, it matches on this thread, where each batch of lines runs to its end.
*/
function lineMatcher(re, signal) {
	let reply = promiseWithResolvers();
	const fail = (cause) => {
		reply.promise.catch(() => {});
		reply.reject(Object.assign(new ToolError(`grep: search failed: ${cause.message}`), { cause }));
	};
	const start = async () => {
		try {
			const worker = new worker_threads.Worker(GREP_WORKER_SOURCE, {
				eval: true,
				workerData: re.source,
				env: {},
				execArgv: [],
				stdout: true,
				stderr: true,
				resourceLimits: { stackSizeMb: 8 }
			});
			signal.addEventListener("abort", () => void worker.terminate(), { once: true });
			worker.on("message", (matched) => {
				reply.resolve(matched);
				reply = promiseWithResolvers();
			});
			worker.on("error", fail);
			worker.on("exit", (code) => fail(new AnthropicError(`worker exited with code ${code}`)));
			await reply.promise;
			return worker;
		} catch {
			return null;
		}
	};
	let starting;
	return async (lines) => {
		if (signal.aborted) return [];
		const worker = await (starting ?? (starting = start()));
		if (signal.aborted) return [];
		if (worker) {
			worker.postMessage(lines);
			return reply.promise;
		}
		const matched = [];
		try {
			for (const line of lines) matched.push(re.test(line));
		} catch {}
		return matched;
	};
}
var GREP_WORKER_SOURCE = `
const { parentPort, workerData } = require('node:worker_threads');
let re;
parentPort.on('message', (lines) => {
  re ??= new RegExp(workerData);
  const matched = [];
  try {
    for (const line of lines) matched.push(re.test(line));
  } catch {}
  parentPort.postMessage(matched);
});
parentPort.postMessage([]);
`;
export { BashSession, BashTimeoutError, DEFAULT_MEMORY_SYNC_INTERVAL_MS, MARKER_PATH, MEMORY_FLUSH_TIMEOUT_MS, MIN_MEMORY_SYNC_INTERVAL_MS, SessionMemoryError, SessionMemoryStores, betaAgentToolset20260401, betaBashTool, betaEditTool, betaGlobTool, betaGrepTool, betaReadTool, betaWriteTool, extractSkillArchive, resolvePath, setupSkills };
