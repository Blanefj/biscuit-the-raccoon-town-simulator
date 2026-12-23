import { S as __classPrivateFieldSet, x as __classPrivateFieldGet } from "../main.js";
import { a as fs, o as os, path, r as crypto } from "./node-Dyeu8Sz9.js";
// node_modules/@anthropic-ai/sdk/internal/secure-fs/fold-name.mjs
/** One spelling for the names that some file system takes for one entry. Only for refusing: it folds too much. */
function foldName(name, windows) {
	const folded = name.replace(/[\u200c-\u200f\u202a-\u202e\u206a-\u206f\ufeff]/g, "").normalize("NFD").toLowerCase().toUpperCase().toLowerCase();
	return windows ? folded.replace(/:.*$/s, "").replace(/[. ]+$/, "") : folded;
}
// node_modules/@anthropic-ai/sdk/internal/secure-fs/node.mjs
var _TrustedPath_path;
var _SubprocessPath_path;
var _AnchoredDir_handle;
var _PlainDir_path;
var fsp = fs.promises;
var MESSAGES = {
	"invalid-path": "not a path this module accepts",
	"escapes-root": "path leads outside the root",
	"not-found": "no such file or directory",
	exists: "already exists",
	"not-a-file": "not a regular file",
	"not-a-directory": "not a directory",
	"read-only": "inside a read-only directory",
	"too-large": "larger than the limit",
	"limit-exceeded": "more entries or bytes than the limit",
	"insecure-permissions": "owner or permissions are too open",
	io: "file system error"
};
var SecureFSError = /* @__PURE__ */ (() => {
	class SecureFSError extends Error {
		constructor(code, path, more = {}) {
			path = path.replace(UNPRINTABLE, "�");
			super(MESSAGES[code] + (more.errno ? " (" + more.errno + ")" : "") + ": " + JSON.stringify(path) + (more.detail ? ". " + more.detail : ""));
			this.name = "SecureFSError";
			this.code = code;
			this.path = path;
			this.errno = more.errno;
		}
	}
	return SecureFSError;
})();
/** A location chosen by someone the program trusts. The only way to name a place that is not inside a Root. */
var TrustedPath = /* @__PURE__ */ (() => {
	/** A location chosen by someone the program trusts. The only way to name a place that is not inside a Root. */
	class TrustedPath {
		constructor(_key, path$1) {
			_TrustedPath_path.set(this, void 0);
			__classPrivateFieldSet(this, _TrustedPath_path, path.resolve(path$1), "f");
		}
		/** States that whoever chose this string may point anywhere the process can reach. */
		static trust(path) {
			return new TrustedPath(construct, path);
		}
		/** The value of an environment variable, trimmed. Unset or empty is undefined. */
		static fromEnv(variable) {
			const value = process.env[variable]?.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");
			return value ? new TrustedPath(construct, value) : void 0;
		}
		static home() {
			let home = "";
			try {
				home = os.homedir();
			} catch {}
			if (!path.isAbsolute(home)) throw new SecureFSError("invalid-path", "~", { detail: "the home directory is not known" });
			return new TrustedPath(construct, home);
		}
		/** One more name, from anyone. A link at the name is followed. */
		child(name) {
			return new TrustedPath(construct, path.join(__classPrivateFieldGet(this, _TrustedPath_path, "f"), parseName(name)));
		}
		/** To show to someone, or to hand to a process. */
		get value() {
			return __classPrivateFieldGet(this, _TrustedPath_path, "f");
		}
	}
	_TrustedPath_path = /* @__PURE__ */ new WeakMap();
	return TrustedPath;
})();
/** A directory that untrusted paths cannot leave. A path is relative and from anyone, and '' is the root. */
var Root = class Root {
	constructor(_key, state) {
		states.set(this, state);
	}
	/** The directory at a trusted path. Links on the way are followed, so no untrusted party may write on the way. */
	static at(dir, options) {
		return new Root(construct, {
			top: dir.value,
			floor: [],
			keepPermissions: options.replacedFiles === "keep-permissions",
			readOnly: []
		});
	}
	/** The same, created owner-only with any missing parents. One that is there is taken as it is, owner and mode too. */
	static async ensure(dir, options) {
		await fsp.mkdir(dir.value, {
			recursive: true,
			mode: DIR_MODE
		}).catch((e) => {
			if ([
				"EEXIST",
				"ENOENT",
				"ELOOP"
			].includes(errnoOf(e))) throw new SecureFSError("not-a-directory", dir.value);
			throw translate(e, dir.value);
		});
		return Root.at(dir, options);
	}
	/** The first of `dirs` that holds `path`, and the way from there. A relative `path` starts at the first. */
	static async locate(dirs, path$2, options) {
		const names = splitPath(path.resolve(dirs[0]?.value ?? path.sep, path$2));
		for (const dir of dirs) for (const top of [dir.value, await fsp.realpath(dir.value).catch(() => dir.value)]) {
			const prefix = splitPath(top);
			if (startsWith(names, prefix)) return {
				root: Root.at(dir, options),
				path: names.slice(prefix.length).join("/")
			};
		}
		throw new SecureFSError("escapes-root", path$2);
	}
	/** The whole file, or undefined if there is none. */
	async read(path, limits) {
		return withFile(stateOf(this), path, (handle) => readCapped(handle, limits.maxBytes ?? 1e400, path)).catch(absent);
	}
	/** The file in chunks, or undefined if there is none. It is closed when use ends. */
	async readStream(path, use) {
		let opened = false;
		return withFile(stateOf(this), path, (handle, size) => {
			opened = true;
			return use({
				size,
				chunks: readChunks(handle)
			});
		}).catch((e) => opened ? Promise.reject(e) : absent(e));
	}
	/** What is at the path, or undefined if nothing is. */
	async stat(path) {
		return lookup(stateOf(this), parsePath(path), path, { followLeaf: true }, async ({ dir, leaf }) => {
			const st = await fsp.lstat(dir.at(leaf ?? "."), { bigint: true });
			return {
				kind: kindOf(st),
				...infoOf(st)
			};
		}).catch(absent);
	}
	/**
	* Calls visit for every entry below path, sorted, parents first. Links are reported and never entered.
	* visit can return 'skip' to stay out of a directory, or 'stop'. A directory more than 128 levels down is refused.
	*/
	async walk(path, options, visit) {
		let entriesLeft = options.maxEntries ?? 1e400;
		const maxDepth = options.maxDepth ?? 1e400;
		const gone = options.ifUnlistable === "skip" ? () => void 0 : ignore("ENOENT");
		const descend = async (dir, names, depth) => {
			try {
				const listed = [];
				try {
					for await (const raw of listDir(dir.self())) {
						const name = raw.toString("utf8");
						if (TEMP_NAME.test(name)) continue;
						if (!Buffer.from(name, "utf8").equals(raw) || nameProblem(name, WINDOWS)) {
							if (options.ifUnlistable === "refuse") throw new SecureFSError("invalid-path", path, { detail: "the directory has a name that cannot be listed" });
							continue;
						}
						if (--entriesLeft < 0) throw new SecureFSError("limit-exceeded", path);
						listed.push({
							raw,
							name
						});
					}
				} catch (e) {
					if (depth === 1 || e instanceof SecureFSError) throw e;
					gone(e);
					return true;
				}
				listed.sort((a, b) => Buffer.compare(a.raw, b.raw));
				for (const { name } of listed) {
					const st = await fsp.lstat(dir.at(name), { bigint: true }).catch(gone);
					if (!st) continue;
					const verdict = await visit({
						path: [...names, name].join("/"),
						kind: kindOf(st),
						...infoOf(st)
					});
					if (verdict === "stop") return false;
					if (!st.isDirectory() || verdict === "skip" || depth >= maxDepth) continue;
					if (depth > MAX_LEVELS) throw new SecureFSError("invalid-path", path);
					const child = await dir.open(name).catch(gone);
					if (child && !("link" in child) && !await descend(child, [...names, name], depth + 1)) return false;
				}
				return true;
			} finally {
				await dir.close();
			}
		};
		const names = parsePath(path);
		await lookup(stateOf(this), names, path, { followLeaf: true }, async (found) => descend(await openLeafDir(found, path), names, 1));
	}
	/** Creates the file. If one is there already, 'replace' swaps it atomically and 'refuse' throws. */
	async write(path, data, options) {
		const state = stateOf(this);
		const replace = options.ifExists === "replace";
		await lookup(state, parsePath(path), path, {
			followLeaf: replace,
			makeParents: true,
			changes: true
		}, async ({ dir, leaf }) => {
			if (leaf === void 0) throw new SecureFSError(replace ? "not-a-file" : "exists", path);
			const existing = await fsp.lstat(dir.at(leaf)).catch(ignore("ENOENT"));
			if (existing && !replace) throw new SecureFSError("exists", path);
			if (existing && !existing.isFile()) throw new SecureFSError("not-a-file", path);
			const mode = state.keepPermissions && existing ? existing.mode & 511 : FILE_MODE;
			await (replace ? writeViaTemp : writeExclusive)(dir, leaf, mode, data, path);
		});
	}
	/** Removes a file or a link. */
	async remove(path) {
		await withEntry(stateOf(this), path, async (dir, leaf) => {
			if ((await fsp.lstat(dir.at(leaf))).isDirectory()) throw new SecureFSError("not-a-file", path);
			await fsp.unlink(dir.at(leaf));
		});
	}
	/**
	* Removes what is at the path, with everything in it. Nothing there is no failure. Links are removed, not entered.
	* The root itself is refused, and so is a directory more than 128 levels down.
	*/
	async removeTree(path) {
		await withEntry(stateOf(this), path, (dir, leaf) => removeEntry(dir, leaf)).catch((e) => {
			if (e.code !== "not-found") throw e;
		});
	}
	/** Moves a file or directory. Refuses if the destination exists. */
	async rename(from, to) {
		const state = stateOf(this);
		await withEntry(state, from, async (dir, leaf) => {
			await fsp.lstat(dir.at(leaf));
			await lookup(state, parsePath(to), to, {
				followLeaf: false,
				makeParents: true,
				changes: true
			}, async (target) => {
				if (target.leaf === void 0) throw new SecureFSError("exists", to);
				if (await fsp.lstat(target.dir.at(target.leaf)).catch(ignore("ENOENT"))) throw new SecureFSError("exists", to);
				await fsp.rename(dir.at(leaf), target.dir.at(target.leaf));
			});
		});
	}
	/**
	* Writes a whole directory in this one, or nothing. One name, from anyone. Refuses if it exists at the start.
	* maxEntries counts what the call creates, not what is handed in.
	*/
	async writeTree(name, entries, limits) {
		const state = stateOf(this);
		let entriesLeft = limits.maxEntries ?? 1e400;
		const count = () => {
			if (--entriesLeft < 0) throw new SecureFSError("limit-exceeded", name);
		};
		const budget = { bytes: limits.maxTotalBytes ?? 1e400 };
		const floor = await lookup(state, [parseName(name)], name, {
			followLeaf: false,
			changes: true
		}, async ({ dir, names }) => {
			if (await fsp.lstat(dir.at(name)).catch(ignore("ENOENT"))) throw new SecureFSError("exists", name);
			const temp = tempName();
			await fsp.mkdir(dir.at(temp), { mode: DIR_MODE });
			try {
				const staged = {
					...state,
					floor: [...names.slice(0, -1), temp]
				};
				for await (const entry of entries) {
					const options = {
						followLeaf: false,
						makeParents: true,
						onMkdir: count
					};
					await lookup(staged, parsePath(entry.path), entry.path, options, async ({ dir, leaf }) => {
						if (leaf === void 0) throw new SecureFSError("invalid-path", entry.path);
						if (entry.kind === "dir") return fsp.mkdir(dir.at(leaf), { mode: DIR_MODE }).then(count, ignore("EEXIST"));
						count();
						await writeExclusive(dir, leaf, entry.executable ? EXECUTABLE_MODE : FILE_MODE, entry.content, entry.path, budget);
					});
				}
				await fsp.rename(dir.at(temp), dir.at(name));
			} catch (e) {
				await removeEntry(dir, temp).catch(() => {});
				throw e;
			}
			return names;
		});
		return new OwnedRoot(construct, {
			...state,
			floor,
			keepPermissions: false
		});
	}
	/** A narrower root at a directory in this one, created if it is missing. One name, from anyone, and never a path. */
	async ensureRoot(name) {
		const state = stateOf(this);
		parseName(name);
		const floor = await lookup(state, [name], name, { followLeaf: true }, async (found) => {
			await (await openLeafDir(found, name)).close();
			return found.names;
		}).catch((e) => {
			if (e.code !== "not-found") throw e;
			return lookup(state, [name, tempName()], name, {
				followLeaf: false,
				makeParents: true,
				changes: true
			}, async (found) => found.names.slice(0, -1));
		});
		return new Root(construct, {
			...state,
			floor
		});
	}
	/** A new directory in this one. Refuses if anything is already there. One name, like ensureRoot. */
	async createRoot(name) {
		const state = stateOf(this);
		const floor = await lookup(state, [parseName(name)], name, {
			followLeaf: false,
			changes: true
		}, async ({ dir, names }) => {
			await fsp.mkdir(dir.at(name), { mode: DIR_MODE });
			return names;
		});
		return new OwnedRoot(construct, {
			...state,
			floor,
			keepPermissions: false
		});
	}
	/** The same root, refusing every change under these directories, by any path or link. Touches nothing. */
	withReadOnly(dirs) {
		const state = stateOf(this);
		return new Root(construct, {
			...state,
			readOnly: [...state.readOnly, ...dirs.map((dir) => dir.value)]
		});
	}
	/**
	* Where something inside this root is on the host, for a process to be spawned on it.
	* The process looks the path up again, so what was checked here holds for this instant only.
	*/
	async pathForSubprocess(path$3) {
		const state = stateOf(this);
		return lookup(state, parsePath(path$3), path$3, { followLeaf: true }, async ({ dir, leaf, names }) => {
			await fsp.lstat(dir.at(leaf ?? "."));
			return new SubprocessPath(construct, path.join(await fsp.realpath(state.top), ...names));
		});
	}
};
/** A root this process created. Only such a root can delete itself. */
var OwnedRoot = class extends Root {
	/** Removes the directory and everything in it. */
	async destroy() {
		const state = stateOf(this);
		const name = state.floor[state.floor.length - 1];
		await lookup({
			...state,
			floor: state.floor.slice(0, -1)
		}, [name], "", {
			followLeaf: false,
			changes: true
		}, async ({ dir }) => {
			if (!(await fsp.lstat(dir.at(name))).isDirectory()) throw new SecureFSError("not-a-directory", "");
			await removeEntry(dir, name);
		}).catch(absent);
	}
};
/** Where something in a Root is on the host, for a process. Its name may come from anyone, so it is no TrustedPath. */
var SubprocessPath = /* @__PURE__ */ (() => {
	/** Where something in a Root is on the host, for a process. Its name may come from anyone, so it is no TrustedPath. */
	class SubprocessPath {
		constructor(_key, path) {
			_SubprocessPath_path.set(this, void 0);
			__classPrivateFieldSet(this, _SubprocessPath_path, path, "f");
		}
		get value() {
			return __classPrivateFieldGet(this, _SubprocessPath_path, "f");
		}
	}
	_SubprocessPath_path = /* @__PURE__ */ new WeakMap();
	return SubprocessPath;
})();
/** A secret this program wrote, or undefined if there is none. Refused if anyone else can read or write it. */
function readSecretFile(path) {
	return readChecked(path, 63, "chmod 600");
}
/** A file that decides where secrets go, or undefined if there is none. Refused if anyone else can change it. */
function readConfigFile(path) {
	return readChecked(path, 18, "chmod go-w");
}
/** No checks and no caps. For a file that someone else puts in place and rotates, such as a projected token. */
function readUncheckedFile(path) {
	return fsp.readFile(path.value).catch((e) => absent(translate(e, path.value)));
}
/** Owner-only from the first instant, replaced atomically. Missing parents are owner-only. A link there is replaced. */
async function writeSecretFile(path$4, data) {
	const shown = path$4.value;
	await lookup(stateOf(await Root.ensure(TrustedPath.trust(path.dirname(shown)), { replacedFiles: "owner-only" })), [path.basename(shown)], shown, { followLeaf: false }, async ({ dir, leaf }) => {
		await writeViaTemp(dir, leaf, FILE_MODE, data, shown);
		const handle = await fsp.open(dir.self(), flags("dir", true)).catch(() => void 0);
		await handle?.sync().catch(() => {});
		await handle?.close().catch(() => {});
	});
}
/** Where a trusted path leads, then where each link on the way sits. Missing names are kept as written. */
async function resolveTrusted(path) {
	try {
		return (await walkTrusted(path)).places;
	} catch (e) {
		throw translate(e, path);
	}
}
/** Whether a resolved host path is inside one of the directories. For the process module, so that both fold alike. */
async function insideAny(dirs) {
	const prefixes = await Promise.all(dirs.map(async ({ value }) => fold(splitPath((await resolveTrusted(value))[0]))));
	return (resolved) => prefixes.some((prefix) => startsWith(fold(splitPath(resolved)), prefix));
}
var fold = (names) => names.map((name) => foldName(name, WINDOWS));
/** Why a name from untrusted input is refused, or undefined. */
function nameProblem(name, windows) {
	return name.search(UNPRINTABLE) >= 0 ? "the name has a character that cannot be shown" : TEMP_NAME.test(name) ? "the name is reserved for temporary files" : windows && WINDOWS_ALIAS.test(name) ? "Windows takes the name for another file or for a device" : void 0;
}
function checkName(name, shown) {
	const why = nameProblem(name, WINDOWS);
	if (why) throw new SecureFSError("invalid-path", shown, { detail: why });
}
/** A relative path, as a list of names. The empty list is the root itself. */
function parsePath(path) {
	if (Buffer.byteLength(path) > MAX_PATH_BYTES) throw new SecureFSError("invalid-path", path, { detail: "the path is too long" });
	const parts = path.split(SEPARATORS);
	if (path !== "" && parts[0] === "") throw new SecureFSError("invalid-path", path, { detail: "the path must be relative" });
	const names = [];
	for (const part of parts) {
		if (part === "" || part === ".") continue;
		if (part !== "..") names.push(part);
		else if (names.pop() === void 0) throw new SecureFSError("escapes-root", path);
	}
	if (names.length > MAX_LEVELS) throw new SecureFSError("invalid-path", path, { detail: "the path is too long" });
	for (const name of names) checkName(name, path);
	return names;
}
function parseName(name) {
	if (name === "" || name === "." || name === ".." || SEPARATORS.test(name)) throw new SecureFSError("invalid-path", name, { detail: "one file name is expected" });
	checkName(name, name);
	return name;
}
var tempName = () => ".secure-fs-tmp-" + crypto.randomBytes(8).toString("hex");
var startsWith = (names, prefix) => prefix.every((name, i) => names[i] === name);
var splitPath = (path) => path.split(SEPARATORS).filter((part) => part !== "" && part !== ".");
var states = /* @__PURE__ */ new WeakMap();
var stateOf = (root) => states.get(root);
var construct = Symbol("construct");
/** Looks names up one at a time below the root and hands over the open parent of the last one. */
async function lookup(state, names, shown, options, use) {
	const floor = state.floor.length;
	const guard = options.changes && state.readOnly.length > 0 ? await readOnlyGuard(state, shown) : void 0;
	const parts = [...state.floor, ...names];
	let links = 0;
	let steps = 0;
	const follow = (i, target) => {
		if (i < floor || ++links > MAX_LINKS || path.isAbsolute(target)) throw new SecureFSError("escapes-root", shown);
		const targetParts = splitPath(target);
		for (const part of targetParts) if (part !== "..") checkName(part, shown);
		parts.splice(i, 1, ...targetParts);
	};
	restart: for (;;) {
		let dir;
		let i = 0;
		try {
			dir = await openTop(state.top);
			for (; i < parts.length; i++) {
				const part = parts[i];
				if (++steps > MAX_STEPS) throw new SecureFSError("escapes-root", shown);
				if (part === "..") {
					if (i <= floor) throw new SecureFSError("escapes-root", shown);
					parts.splice(i - 1, 2);
					continue restart;
				}
				await guard?.(parts.slice(0, i + 1), dir.at(part), false);
				if (i === parts.length - 1 && i >= floor) {
					const link = options.followLeaf ? await readLink(dir.at(part)) : void 0;
					if (link === void 0) break;
					follow(i, link);
					continue restart;
				}
				if (options.makeParents && i >= floor) await fsp.mkdir(dir.at(part), { mode: DIR_MODE }).then(options.onMkdir, ignore("EEXIST"));
				const child = await dir.open(part);
				if ("link" in child) {
					follow(i, child.link);
					continue restart;
				}
				await dir.close();
				dir = child;
			}
			const leaf = parts.length > floor ? parts[parts.length - 1] : void 0;
			await guard?.(parts, dir.at(leaf ?? "."), true);
			return await use({
				dir,
				leaf,
				names: parts
			});
		} catch (e) {
			if (errnoOf(e) === "ENOTDIR" && (!dir || i < floor)) throw new SecureFSError("not-a-directory", "", { detail: "the root is not a directory" });
			throw translate(e, shown);
		} finally {
			await dir?.close();
		}
	}
}
async function openLeafDir({ dir, leaf }, shown) {
	const child = await dir.open(leaf ?? ".");
	if ("link" in child) throw new SecureFSError("escapes-root", shown);
	return child;
}
async function openTop(path) {
	anchoring ?? (anchoring = process.platform === "linux" && !OLD_DENO && process.permission?.has("fs.write", "/proc/self/fd") !== false && !!await fsp.stat("/proc/self/fd").catch(ignore("ENOENT", "EACCES", "EPERM", "NotCapable")));
	if (anchoring) return new AnchoredDir(await fsp.open(path, flags("dir", true)));
	if (!(await fsp.stat(path)).isDirectory()) throw osError("ENOTDIR");
	return new PlainDir(path);
}
var OLD_DENO = /^(1\.|2\.[0-7]\.|2\.8\.[0-2]$)/.test(process.versions["deno"] ?? "");
var NAMES = OLD_DENO ? {} : { encoding: "buffer" };
var anchoring;
var join = (dir, name) => typeof dir === "string" && typeof name === "string" ? dir + path.sep + name : Buffer.concat([
	Buffer.from(dir),
	Buffer.from(path.sep),
	Buffer.from(name)
]);
var AnchoredDir = /* @__PURE__ */ (() => {
	/** Linux: names resolve against an open descriptor, so a swapped parent cannot redirect them. */
	class AnchoredDir {
		constructor(handle) {
			_AnchoredDir_handle.set(this, void 0);
			__classPrivateFieldSet(this, _AnchoredDir_handle, handle, "f");
		}
		self() {
			return "/proc/self/fd/" + __classPrivateFieldGet(this, _AnchoredDir_handle, "f").fd;
		}
		at(name) {
			return join(this.self(), name);
		}
		async open(name) {
			try {
				return new AnchoredDir(await fsp.open(this.at(name), flags("dir")));
			} catch (e) {
				if (errnoOf(e) !== "ELOOP" && errnoOf(e) !== "ENOTDIR") throw e;
				const link = await readLink(this.at(name));
				if (link === void 0) throw e;
				return { link };
			}
		}
		close() {
			return __classPrivateFieldGet(this, _AnchoredDir_handle, "f").close();
		}
	}
	_AnchoredDir_handle = /* @__PURE__ */ new WeakMap();
	return AnchoredDir;
})();
var PlainDir = /* @__PURE__ */ (() => {
	/** Everywhere else: names resolve against a path whose components were each looked at. */
	class PlainDir {
		constructor(path) {
			_PlainDir_path.set(this, void 0);
			__classPrivateFieldSet(this, _PlainDir_path, path, "f");
		}
		self() {
			return __classPrivateFieldGet(this, _PlainDir_path, "f");
		}
		at(name) {
			return join(__classPrivateFieldGet(this, _PlainDir_path, "f"), name);
		}
		async open(name) {
			const st = await fsp.lstat(this.at(name));
			const link = st.isSymbolicLink() ? await readLink(this.at(name)) : void 0;
			if (link !== void 0) return { link };
			if (!st.isDirectory()) throw osError("ENOTDIR");
			return new PlainDir(this.at(name));
		}
		async close() {}
	}
	_PlainDir_path = /* @__PURE__ */ new WeakMap();
	return PlainDir;
})();
/** The names in a directory, in bytes. */
async function* listDir(path) {
	if ("bun" in process.versions || "deno" in process.versions) {
		for (const name of await fsp.readdir(path, NAMES)) yield Buffer.from(name);
		return;
	}
	const dir = await fsp.opendir(path, { encoding: "buffer" });
	for await (const { name } of dir) yield Buffer.from(name);
}
/** undefined: no link is there. */
async function readLink(path) {
	const raw = await fsp.readlink(path, { encoding: "buffer" }).then((bytes) => Buffer.from(bytes), ignore("EINVAL", "ENOENT", "ENOTDIR"));
	if (raw && !Buffer.from(raw.toString()).equals(raw)) throw osError("EILSEQ");
	return raw?.toString();
}
/** How to open. Chosen by platform: some runtimes give a constant that a platform lacks a value all the same. */
function flags(what, followLinks = false) {
	if (WINDOWS) return what === "create" ? "wx" : "r";
	const c = fs.constants;
	const O_CLOEXEC = process.platform === "linux" ? 524288 : process.platform === "darwin" ? 16777216 : 0;
	return (what === "dir" ? c.O_RDONLY | c.O_DIRECTORY : what === "file" ? c.O_RDONLY | c.O_NONBLOCK : c.O_WRONLY | c.O_CREAT | c.O_EXCL) | O_CLOEXEC | (followLinks ? 0 : c.O_NOFOLLOW);
}
/**
* places: what resolveTrusted returns.
* ups: each '..' on the way, as an entry of the directory it steps out of. Moving that directory moves the path.
*/
async function walkTrusted(path$5) {
	const links = [];
	const ups = [];
	let at = path.parse(path$5).root;
	const rest = splitPath(path$5.slice(at.length));
	let steps = 0;
	for (let name = rest.shift(); name !== void 0; name = rest.shift()) {
		if (++steps > MAX_STEPS) throw osError("ELOOP");
		const next = path.join(at, name);
		if (name === "..") ups.push(at + path.sep + name);
		const target = name === ".." ? void 0 : await readLink(next);
		if (target === void 0) {
			at = await longPath(next);
			continue;
		}
		if (links.push(next) > MAX_TRUSTED_LINKS) throw osError("ELOOP");
		if (path.isAbsolute(target)) at = path.parse(target).root;
		rest.unshift(...splitPath(path.isAbsolute(target) ? target.slice(at.length) : target));
	}
	return {
		places: [await longPath(at), ...links],
		ups
	};
}
/** On Windows an entry can have a short name too. This gives the long one. A missing entry is kept as written. */
var longPath = async (path) => WINDOWS && await fsp.realpath(path).catch(ignore("ENOENT", "ENOTDIR")) || path;
/**
* Refuses an entry, with its names counted from the top, that is inside a read-only directory. whole: or that contains
* one. Both sides are resolved first. Every link and every '..' that a read-only path goes through is read-only too.
*/
async function readOnlyGuard(state, shown) {
	const known = /* @__PURE__ */ new Map();
	const enter = async (parent, name, entry) => {
		const names = [...parent, ...fold([name])];
		const st = WINDOWS ? void 0 : await fsp.lstat(entry, { bigint: true }).catch(() => void 0);
		if (st === void 0) return names;
		const id = st.dev + ":" + st.ino;
		if (!known.has(id)) known.set(id, names);
		return known.get(id);
	};
	const namesAt = /* @__PURE__ */ new Map();
	const namesOf = async (path$6) => {
		const up = path.dirname(path$6);
		const names = namesAt.get(path$6) ?? (up === path$6 ? fold(splitPath(path$6)) : await enter(await namesOf(up), path.basename(path$6), path$6));
		namesAt.set(path$6, names);
		return names;
	};
	const dirs = [];
	let top;
	try {
		top = await namesOf((await walkTrusted(state.top)).places[0]);
		for (const path$7 of state.readOnly) {
			const { places, ups } = await walkTrusted(path$7);
			for (const place of places) dirs.push(await namesOf(place));
			for (const up of ups) dirs.push([...await namesOf(path.dirname(up)), ".."]);
		}
	} catch {
		throw new SecureFSError("read-only", shown, { detail: "a read-only directory could not be resolved" });
	}
	const real = [top];
	return async (names, entry, whole) => {
		const last = names.length;
		if (last > 0) real[last] = await enter(real[last - 1], names[last - 1], entry);
		const target = real[last];
		if (dirs.some((dir) => startsWith(target, dir) || whole && startsWith(dir, target))) throw new SecureFSError("read-only", shown);
	};
}
function withFile(state, path, use) {
	return lookup(state, parsePath(path), path, { followLeaf: true }, async ({ dir, leaf }) => {
		if (leaf === void 0) throw new SecureFSError("not-a-file", path);
		const handle = await fsp.open(dir.at(leaf), flags("file"));
		try {
			const st = await handle.stat();
			if (!st.isFile()) throw new SecureFSError("not-a-file", path);
			return await use(handle, st.size);
		} finally {
			await handle.close();
		}
	});
}
/** Reads to the end, not to the size stat reported: the file can grow in between. */
async function readCapped(handle, maxBytes, shown) {
	const chunks = [];
	let total = 0;
	for await (const chunk of readChunks(handle)) {
		total += chunk.length;
		if (total > maxBytes) throw new SecureFSError("too-large", shown);
		chunks.push(chunk);
	}
	return Buffer.concat(chunks, total);
}
/** Not createReadStream: before 1.4, Bun then leaves the file open. */
async function* readChunks(handle) {
	const size = 65536;
	for (;;) {
		const { bytesRead, buffer } = await handle.read(Buffer.alloc(size), 0, size, null);
		if (bytesRead === 0) return;
		yield buffer.subarray(0, bytesRead);
	}
}
async function readChecked(path, forbidden, fix) {
	const shown = path.value;
	let handle;
	try {
		handle = await fsp.open(shown, flags("file", true));
		const st = await handle.stat();
		if (!st.isFile()) throw new SecureFSError("not-a-file", shown);
		const uid = process.geteuid?.();
		if (uid !== void 0) {
			const ownerOk = uid === 0 || st.uid === uid || st.uid === 0;
			if (!ownerOk || (st.mode & forbidden) !== 0) {
				const found = "It belongs to uid " + st.uid + " with mode " + octal(st.mode);
				const wanted = "It must belong to uid " + uid + " or to the root user, with none of the bits " + octal(forbidden);
				throw new SecureFSError("insecure-permissions", shown, { detail: found + ". " + wanted + ". Fix: " + (ownerOk ? fix : "chown " + uid) });
			}
		}
		return await readCapped(handle, MAX_CHECKED_BYTES, shown);
	} catch (e) {
		return absent(translate(e, shown));
	} finally {
		await handle?.close();
	}
}
var octal = (mode) => "0" + (mode & 511).toString(8).padStart(3, "0");
var kindOf = (st) => st.isFile() ? "file" : st.isDirectory() ? "dir" : st.isSymbolicLink() ? "link" : "other";
var infoOf = (st) => ({
	size: Number(st.size),
	mtimeNs: st.mtimeNs,
	ctimeNs: st.ctimeNs,
	executable: (st.mode & 64n) !== 0n
});
async function writeViaTemp(dir, leaf, mode, data, shown) {
	const temp = tempName();
	await writeExclusive(dir, temp, mode, data, shown);
	await fsp.rename(dir.at(temp), dir.at(leaf)).catch(async (e) => {
		await fsp.unlink(dir.at(temp)).catch(() => {});
		throw e;
	});
}
/** common: what is left of a limit on all the files of a tree together. */
async function writeExclusive(dir, name, mode, data, shown, common) {
	const whole = typeof data === "string" || data instanceof Uint8Array;
	const budget = common ?? { bytes: whole ? 1e400 : data.maxBytes ?? 1e400 };
	const handle = await fsp.open(dir.at(name), flags("create"), FILE_MODE);
	try {
		if (mode !== FILE_MODE) await handle.chmod(mode).catch(ignore(...NOT_ON_THIS_DISK));
		for await (const chunk of whole ? [data] : data.stream) {
			budget.bytes -= typeof chunk === "string" ? Buffer.byteLength(chunk) : chunk.byteLength;
			if (budget.bytes < 0) throw new SecureFSError(common ? "limit-exceeded" : "too-large", shown);
			await handle.writeFile(chunk);
		}
		if (!common) await handle.sync().catch(ignore(...NOT_ON_THIS_DISK));
		await handle.close();
	} catch (e) {
		await handle.close().catch(() => {});
		await fsp.unlink(dir.at(name)).catch(() => {});
		throw e;
	}
}
/** For a call that removes or moves what is at the path. The root itself is refused. */
function withEntry(state, path, use) {
	return lookup(state, parsePath(path), path, {
		followLeaf: false,
		changes: true
	}, async ({ dir, leaf }) => {
		if (leaf === void 0) throw new SecureFSError("invalid-path", path);
		return use(dir, leaf);
	});
}
async function removeEntry(dir, name, depth = 1) {
	if (!(await fsp.lstat(dir.at(name))).isDirectory()) return fsp.unlink(dir.at(name));
	if (depth > MAX_LEVELS + 1) throw osError("ENAMETOOLONG");
	const child = await dir.open(name);
	if ("link" in child) return fsp.unlink(dir.at(name));
	try {
		for (const entry of await fsp.readdir(child.self(), NAMES)) await removeEntry(child, entry, depth + 1).catch(ignore("ENOENT"));
	} finally {
		await child.close();
	}
	await fsp.rmdir(dir.at(name));
}
/** Node's file system errors have host paths in their text, so they are translated. */
function translate(e, shown) {
	if (typeof e?.syscall !== "string") return e;
	const errno = errnoOf(e) ?? "UNKNOWN";
	if (errno === "EILSEQ") return new SecureFSError("invalid-path", shown, { detail: "a link on the way has a target that is not valid UTF-8" });
	const code = ERRNO_CODES[errno];
	return code ? new SecureFSError(code, shown) : new SecureFSError("io", shown, { errno });
}
var ERRNO_CODES = {
	ENOENT: "not-found",
	EEXIST: "exists",
	EISDIR: "not-a-file",
	ENOTDIR: "not-a-directory",
	ENAMETOOLONG: "invalid-path"
};
/**
* A file that is not there, also because its parent is a file, is an ordinary answer. Every other refusal throws.
* So does a root that is itself no directory, which is the path ''. Or a caller would take the root for gone.
*/
var absent = (e) => {
	const code = e?.code;
	if (code !== "not-found" && (code !== "not-a-directory" || e.path === "")) throw e;
};
/** What the module finds out itself, in the shape of Node's errors, for translate. */
var osError = (code) => Object.assign(/* @__PURE__ */ new Error(), {
	code,
	syscall: "none"
});
/** A permission that Deno denies has no code, only a name. */
var errnoOf = (e) => e?.code ?? e?.name;
var ignore = (...errnos) => (e) => {
	if (!errnos.includes(errnoOf(e))) throw e;
};
/** From a step that some disks cannot do at all, such as network and FUSE mounts. */
var NOT_ON_THIS_DISK = [
	"EINVAL",
	"ENOTSUP",
	"EOPNOTSUPP",
	"ENOSYS"
];
var FILE_MODE = 384;
var EXECUTABLE_MODE = 448;
var DIR_MODE = 448;
var MAX_LINKS = 8;
var MAX_STEPS = 8192;
var MAX_PATH_BYTES = 4096;
var MAX_LEVELS = 128;
var MAX_TRUSTED_LINKS = 40;
var MAX_CHECKED_BYTES = 1048576;
var TEMP_NAME = /^\.secure-fs-tmp-[0-9a-f]{16}$/;
var WINDOWS = os.platform() === "win32";
var SEPARATORS = WINDOWS ? /[\\/]/ : /\//;
var WINDOWS_ALIAS = /[. ]$|:|~[0-9]|^(con|prn|aux|nul|(com|lpt)[1-9¹²³]|con(in|out)\$) *(\.|$)/i;
var UNPRINTABLE = /[\x00-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]|\p{Cs}/gu;
export { Root, SecureFSError, SubprocessPath, TrustedPath, insideAny, readConfigFile, readSecretFile, readUncheckedFile, resolveTrusted, foldName as t, writeSecretFile };
