/* @ts-self-types="./qxp_core_wasm.d.ts" */

/**
 * Frame encryption of one call membership (SFrame, RFC 9605, under keys
 * from the conversation's MLS exporter). Stays usable while the client is
 * busy; it no longer learns new members once the membership closes.
 */
export class CallFrames {
    static __wrap(ptr) {
        const obj = Object.create(CallFrames.prototype);
        obj.__wbg_ptr = ptr;
        CallFramesFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CallFramesFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_callframes_free(ptr, 0);
    }
    /**
     * @returns {FrameCounts}
     */
    counts() {
        const ret = wasm.callframes_counts(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Decrypts a frame that came on a stream of member `peer` (from the
     * relay's stream lines); a frame of any other member, or one its
     * sender's statements do not cover, throws.
     * @param {Uint8Array} frame
     * @param {number} peer
     * @returns {Uint8Array}
     */
    decryptFrom(frame, peer) {
        const ptr0 = passArray8ToWasm0(frame, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.callframes_decryptFrom(this.__wbg_ptr, ptr0, len0, peer);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v2;
    }
    /**
     * Pads `payload` to a multiple of `slot` bytes and encrypts it; the
     * frame goes in the statement list of `track`.
     * @param {Uint8Array} payload
     * @param {number} slot
     * @param {number} track
     * @returns {Uint8Array}
     */
    encrypt(payload, slot, track) {
        const ptr0 = passArray8ToWasm0(payload, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.callframes_encrypt(this.__wbg_ptr, ptr0, len0, slot, track);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v2;
    }
    /**
     * A message of the relay's data channel (a member's statement or
     * broadcast manifest);
     * throws (and counts) when it does not verify.
     * @param {Uint8Array} message
     */
    onStatement(message) {
        const ptr0 = passArray8ToWasm0(message, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.callframes_onStatement(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Our statements to send on the relay's data channel, one message each.
     * @returns {Uint8Array[]}
     */
    takeStatements() {
        const ret = wasm.callframes_takeStatements(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
}
if (Symbol.dispose) CallFrames.prototype[Symbol.dispose] = CallFrames.prototype.free;

/**
 * The client as seen from JavaScript.
 */
export class QxpClient {
    static __wrap(ptr) {
        const obj = Object.create(QxpClient.prototype);
        obj.__wbg_ptr = ptr;
        QxpClientFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        QxpClientFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_qxpclient_free(ptr, 0);
    }
    /**
     * Answers a ringing call. Then `connectCall`.
     * @param {CallId} call
     * @returns {Promise<void>}
     */
    acceptCall(call) {
        const ptr0 = passStringToWasm0(call, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_acceptCall(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Accepts a short invite code typed by the user; resolves with the new
     * contact id. A malformed code rejects with `invalid` (no network
     * use); an unknown, used or expired one with `notFound`. Takes about a
     * second (Argon2id over up to four time windows).
     * @param {string} code
     * @returns {Promise<string>}
     */
    acceptInviteCode(code) {
        const ptr0 = passStringToWasm0(code, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_acceptInviteCode(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * @param {string} link
     * @returns {Promise<string>}
     */
    acceptInvite(link) {
        const ptr0 = passStringToWasm0(link, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_acceptInvite(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * The user saw the split view alarm: the channel is read again from
     * its first leaf on the next `openChannel`.
     * @param {string | undefined} channel
     */
    acknowledgeChannelSplitView(channel) {
        const ret = wasm.qxpclient_acknowledgeChannelSplitView(this.__wbg_ptr, channel);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    acknowledgeFeedSplitView() {
        wasm.qxpclient_acknowledgeFeedSplitView(this.__wbg_ptr);
    }
    /**
     * Adds the devices of the KeyPackages in one commit; their invitations
     * are ready once the feed has ordered it (`groupChanged` event).
     * @param {ConversationId} id
     * @param {Uint8Array[]} key_packages
     * @returns {Promise<void>}
     */
    addGroupMembers(id, key_packages) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_addGroupMembers(this.__wbg_ptr, ptr0, len0, key_packages);
        return ret;
    }
    /**
     * @param {CallId} call
     * @param {MemberRef} member
     * @returns {Promise<void>}
     */
    admitToCall(call, member) {
        const ptr0 = passStringToWasm0(call, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_admitToCall(this.__wbg_ptr, ptr0, len0, member);
        return ret;
    }
    /**
     * Takes the session another household device sent.
     * @param {Uint8Array} message
     * @returns {Promise<void>}
     */
    adoptHouseholdSession(message) {
        const ptr0 = passArray8ToWasm0(message, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_adoptHouseholdSession(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Resets every switch to the profile's values and returns them.
     * @param {PrivacyProfile} profile
     * @returns {Settings}
     */
    applyPrivacyProfile(profile) {
        const ret = wasm.qxpclient_applyPrivacyProfile(this.__wbg_ptr, profile);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {MessageId} id
     * @returns {AttachmentState}
     */
    attachmentState(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_attachmentState(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Our avatar as sent (WebP without metadata), if any.
     * @returns {Uint8Array | undefined}
     */
    avatar() {
        const ret = wasm.qxpclient_avatar(this.__wbg_ptr);
        let v1;
        if (ret[0] !== 0) {
            v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
    }
    /**
     * Whether account backups are on (the recovery words were confirmed
     * or typed on this device). They are then written automatically
     * (`maintenance`) after a change, within 6 hours, and monthly.
     * @returns {boolean}
     */
    backupEnabled() {
        const ret = wasm.qxpclient_backupEnabled(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * True when the words changed and the backup of this device waits for
     * the present ones (`restoreBackup`).
     * @returns {boolean}
     */
    backupNeedsWords() {
        const ret = wasm.qxpclient_backupNeedsWords(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Writes a backup version now; resolves with its number.
     * @returns {Promise<number>}
     */
    backupNow() {
        const ret = wasm.qxpclient_backupNow(this.__wbg_ptr);
        return ret;
    }
    /**
     * Badges of the account (sorted ids, from the last login).
     * @returns {string[]}
     */
    badgeList() {
        const ret = wasm.qxpclient_badgeList(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Order, places and colours of our badges (`BadgeLook`).
     * @returns {BadgeLook}
     */
    badgeLook() {
        const ret = wasm.qxpclient_badgeLook(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Bans members (or requesters): removed, and never added again.
     * @param {ConversationId} id
     * @param {MemberRef[]} members
     * @returns {Promise<void>}
     */
    banGroupMembers(id, members) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_banGroupMembers(this.__wbg_ptr, ptr0, len0, members);
        return ret;
    }
    /**
     * Our banner as sent (WebP without metadata), if any.
     * @returns {Uint8Array | undefined}
     */
    banner() {
        const ret = wasm.qxpclient_banner(this.__wbg_ptr);
        let v1;
        if (ret[0] !== 0) {
            v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
    }
    /**
     * Blocks a contact on this device: its messages are dropped unseen,
     * nothing is sent to it, its invitations are refused. Idempotent.
     * @param {ConversationId} id
     */
    block(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_block(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * The frame keys of the call we are connected to.
     * @returns {CallFrames}
     */
    callFrames() {
        const ret = wasm.qxpclient_callFrames(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return CallFrames.__wrap(ret[0]);
    }
    /**
     * The waiting list, the removed members and what this device may do;
     * `undefined` for an unknown or one-to-one call.
     * @param {CallId} call
     * @returns {CallHostView | undefined}
     */
    callHostView(call) {
        const ptr0 = passStringToWasm0(call, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_callHostView(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Calls of this device that have not ended.
     * @returns {CallView[]}
     */
    callList() {
        const ret = wasm.qxpclient_callList(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The call history, newest first (at most `maxCallLog` entries),
     * without entries whose disappearing time has come. Read it again
     * on `callState` (ended) and `callMissed`.
     * @returns {CallLogEntry[]}
     */
    callLog() {
        const ret = wasm.qxpclient_callLog(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Whether our own picture is hidden in calls, and its corner.
     * @returns {CallSelfView}
     */
    callSelfView() {
        const ret = wasm.qxpclient_callSelfView(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Whether this user may pin and unpin in the conversation (hide the
     * action otherwise); `false` for an unknown conversation.
     * @param {ConversationId} id
     * @returns {boolean}
     */
    canPinMessages(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_canPinMessages(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] !== 0;
    }
    /**
     * @param {MessageId} id
     */
    cancelAttachment(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_cancelAttachment(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Stops our call before it is answered.
     * @param {CallId} call
     * @returns {Promise<void>}
     */
    cancelCall(call) {
        const ptr0 = passStringToWasm0(call, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_cancelCall(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Changes the password (fresh login with `current` first). Other
     * devices' sessions are revoked; this one gets a new session.
     * @param {string} current
     * @param {string} next
     * @returns {Promise<void>}
     */
    changePassword(current, next) {
        const ptr0 = passStringToWasm0(current, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(next, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_changePassword(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Certifies a moderator key (owner only).
     * @param {string} channel
     * @param {string} key
     * @param {string} name
     * @returns {Promise<void>}
     */
    channelAddModerator(channel, key, name) {
        const ptr0 = passStringToWasm0(channel, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(key, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_channelAddModerator(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        return ret;
    }
    /**
     * @param {string} channel
     * @returns {string}
     */
    channelLink(channel) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passStringToWasm0(channel, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.qxpclient_channelLink(this.__wbg_ptr, ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    /**
     * Our moderator key for a channel, to hand to its owner.
     * @param {string} channel
     * @returns {string}
     */
    channelModeratorKey(channel) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passStringToWasm0(channel, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.qxpclient_channelModeratorKey(this.__wbg_ptr, ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    /**
     * @param {string} channel
     * @returns {ChannelModeratorView[]}
     */
    channelModerators(channel) {
        const ptr0 = passStringToWasm0(channel, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_channelModerators(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Posts under our moderator key; resolves to the post's index.
     * @param {string} channel
     * @param {string} text
     * @param {number | undefined} reply_to
     * @returns {Promise<number>}
     */
    channelPost(channel, text, reply_to) {
        const ptr0 = passStringToWasm0(channel, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_channelPost(this.__wbg_ptr, ptr0, len0, ptr1, len1, reply_to);
        return ret;
    }
    /**
     * Up to `limit` (at most 200) verified posts older than `before`
     * (the newest when absent), oldest first; `before` of the result
     * gives the next older page.
     * @param {number | undefined} before
     * @param {number} limit
     * @param {string | undefined} channel
     * @returns {ChannelPage}
     */
    channelPosts(before, limit, channel) {
        const ret = wasm.qxpclient_channelPosts(this.__wbg_ptr, before, limit, channel);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {string} channel
     * @param {number} index
     * @returns {Promise<void>}
     */
    channelRetract(channel, index) {
        const ptr0 = passStringToWasm0(channel, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_channelRetract(this.__wbg_ptr, ptr0, len0, index);
        return ret;
    }
    /**
     * Revokes a moderator by its base64url id (owner only).
     * @param {string} channel
     * @param {string} moderator
     * @returns {Promise<void>}
     */
    channelRevokeModerator(channel, moderator) {
        const ptr0 = passStringToWasm0(channel, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(moderator, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_channelRevokeModerator(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * `"owner"`, `"moderator"` or `null`: the keys this account holds.
     * @param {string} channel
     * @returns {"owner" | "moderator" | null}
     */
    channelRole(channel) {
        const ptr0 = passStringToWasm0(channel, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_channelRole(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @param {string | undefined} channel
     * @returns {ChannelStatusView}
     */
    channelStatus(channel) {
        const ret = wasm.qxpclient_channelStatus(this.__wbg_ptr, channel);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The flags of every conversation as one snapshot for the user's
     * other devices, to be sealed by the household group (at most 4 096
     * entries). Nothing carries it yet: the web has no household group.
     * @returns {Uint8Array}
     */
    chatFlagsSync() {
        const ret = wasm.qxpclient_chatFlagsSync(this.__wbg_ptr);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * Every conversation whose flags differ from the defaults.
     * @returns {ConversationFlags[]}
     */
    chatFlags() {
        const ret = wasm.qxpclient_chatFlags(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The user compared the safety number of `key` and it did not match:
     * a verified contact loses its mark and is held like one whose key
     * changed. Throws `conflict` when the key changed since.
     * @param {ConversationId} id
     * @param {ContactKeyId} key
     */
    checkFailed(id, key) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(key, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_checkFailed(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Checks a `checking` part (an image or a voice memo, every chunk
     * in): `blobs` are its vault blobs `0..pieces`, concatenated in order.
     * The part then becomes `ready` or `failed`; send `exportMediaBlobs`
     * to the vault afterwards. Rejects `notFound` when nothing waits for
     * a check, `invalid` or `authFailed` for blobs that are not its pieces.
     * @param {MediaId} id
     * @param {Uint8Array} blobs
     */
    checkMedia(id, blobs) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(blobs, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_checkMedia(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Checks the served web release (`version` and hex SHA-256 of its
     * manifest, from `/.well-known/qxchat-web.json`) against the public
     * log and the minimum version of the configuration.
     * @param {string} version
     * @param {string} manifest_sha256
     * @returns {ReleaseStatus}
     */
    checkRelease(version, manifest_sha256) {
        const ptr0 = passStringToWasm0(version, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(manifest_sha256, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_checkRelease(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Deletes the whole call history.
     */
    clearCallLog() {
        wasm.qxpclient_clearCallLog(this.__wbg_ptr);
    }
    /**
     * Erases the messages of a conversation on this device; the
     * conversation stays and the other side keeps its copy.
     * @param {ConversationId} id
     */
    clearHistory(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_clearHistory(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Empties the recently used list; the tone stays.
     * @returns {EmojiPrefs}
     */
    clearRecentEmoji() {
        const ret = wasm.qxpclient_clearRecentEmoji(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {Promise<void>}
     */
    closeChannel() {
        const ret = wasm.qxpclient_closeChannel(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {Promise<void>}
     */
    closeFeed() {
        const ret = wasm.qxpclient_closeFeed(this.__wbg_ptr);
        return ret;
    }
    /**
     * Closes one of our polls.
     * @param {ConversationId} id
     * @param {MessageId} poll
     * @returns {Promise<void>}
     */
    closePoll(id, poll) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(poll, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_closePoll(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * A plane announced another configuration: fetch it again and create
     * the client with it (it must pass the same checks).
     * @returns {boolean}
     */
    configOutdated() {
        const ret = wasm.qxpclient_configOutdated(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Sequence number of the signed configuration in use.
     * @returns {number | undefined}
     */
    configSeq() {
        const ret = wasm.qxpclient_configSeq(this.__wbg_ptr);
        return ret[0] === 0 ? undefined : ret[1];
    }
    /**
     * Accepts to write to a contact under `key`, the one the `keyUnconfirmed` error named,
     * without comparing the safety number: for this contact and this key
     * only (`conflict` when the key changed again meanwhile).
     * @param {ConversationId} id
     * @param {ContactKeyId} key
     */
    confirmKey(id, key) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(key, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_confirmKey(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Joins the Studio for a call we placed or accepted (one call at a
     * time; joining another leaves the first).
     * @param {CallId} call
     * @returns {Promise<void>}
     */
    connectCall(call) {
        const ptr0 = passStringToWasm0(call, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_connectCall(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Opens the feed: a live connection for the current slot, paid by
     * one subscription token. `syncFeed` opens the next slot's connection
     * itself when its rotation time comes.
     * @returns {Promise<void>}
     */
    connectFeed() {
        const ret = wasm.qxpclient_connectFeed(this.__wbg_ptr);
        return ret;
    }
    /**
     * The contact's proven badges, as they are to be drawn.
     * @param {ConversationId} id
     * @returns {BadgeStyle[]}
     */
    contactBadgeStyles(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_contactBadgeStyles(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Badges the contact shows in this conversation, each verified against
     * the conversation, the contact's key and the logged badge key
     * (sorted names; expired and copied proofs are left out).
     * @param {ConversationId} id
     * @returns {string[]}
     */
    contactBadges(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_contactBadges(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayJsValueFromWasm0(ret[0], ret[1]);
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * Contacts (direct conversations).
     * @returns {ContactView[]}
     */
    contactList() {
        const ret = wasm.qxpclient_contactList(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * What the contact of a conversation shared; an expired status is
     * absent. Throws `notFound` for an unknown conversation.
     * @param {ConversationId} id
     * @returns {ContactProfile}
     */
    contactProfile(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_contactProfile(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Rejects `notFound` for an unknown conversation.
     * @param {ConversationId} id
     * @returns {ConversationSettings}
     */
    conversationSettings(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_conversationSettings(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Creates a channel (a `channel-create` token: two a day) and follows
     * it; resolves to its id. `listed`: the server lists it publicly.
     * @param {string} name
     * @param {string} description
     * @param {boolean} listed
     * @returns {Promise<string>}
     */
    createChannel(name, description, listed) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(description, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_createChannel(this.__wbg_ptr, ptr0, len0, ptr1, len1, listed);
        return ret;
    }
    /**
     * Creates an invite link: `uses` 0 for unlimited, `approval` to decide
     * each request, valid `days` (1 to 7).
     * @param {ConversationId} id
     * @param {number} uses
     * @param {boolean} approval
     * @param {number} days
     * @returns {Promise<string>}
     */
    createGroupInvite(id, uses, approval, days) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_createGroupInvite(this.__wbg_ptr, ptr0, len0, uses, approval, days);
        return ret;
    }
    /**
     * Creates a group with this device as its only member and owner.
     * @param {string} name
     * @param {GroupKind} kind
     * @returns {ConversationId}
     */
    createGroup(name, kind) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_createGroup(this.__wbg_ptr, ptr0, len0, kind);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Creates a short invite code, valid 10 minutes and once. The
     * Poste stores only an Argon2id-derived id and the encrypted link
     * secret. Rejects like `createInvite`.
     * @returns {InviteCode}
     */
    createInviteCode() {
        const ret = wasm.qxpclient_createInviteCode(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {Promise<string>}
     */
    createInvite() {
        const ret = wasm.qxpclient_createInvite(this.__wbg_ptr);
        return ret;
    }
    /**
     * Posts a poll; its message (`content.type == "pollCreate"`) appears in
     * the conversation, its tally comes from `pollView`.
     * @param {ConversationId} id
     * @param {PollCreate} poll
     * @returns {MessageId}
     */
    createPoll(id, poll) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_createPoll(this.__wbg_ptr, ptr0, len0, poll);
        return ret;
    }
    /**
     * Accepts or denies a request (`JoinRequestView.request`).
     * @param {ConversationId} id
     * @param {string} request
     * @param {boolean} accept
     * @returns {Promise<void>}
     */
    decideJoinRequest(id, request, accept) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(request, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_decideJoinRequest(this.__wbg_ptr, ptr0, len0, ptr1, len1, accept);
        return ret;
    }
    /**
     * @param {CallId} call
     * @returns {Promise<void>}
     */
    declineCall(call) {
        const ptr0 = passStringToWasm0(call, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_declineCall(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Deletes the account (fresh login with `password` first) and forgets
     * it locally; the page then wipes its vault.
     * @param {string} password
     * @returns {Promise<void>}
     */
    deleteAccount(password) {
        const ptr0 = passStringToWasm0(password, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_deleteAccount(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Deletes the backup (also done by `deleteAccount`).
     * @returns {Promise<void>}
     */
    deleteBackup() {
        const ret = wasm.qxpclient_deleteBackup(this.__wbg_ptr);
        return ret;
    }
    /**
     * Deletes one entry. Throws `notFound` when it is not there.
     * @param {CallId} id
     */
    deleteCallLogEntry(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_deleteCallLogEntry(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Delete for me: removes messages from this device only (the copy,
     * its search entry, its cached file, its notification not yet
     * shown). Nothing is sent and it cannot be undone. Returns how many
     * were removed; ids the conversation does not have are skipped.
     * Throws `invalid` for no id, `notFound` for an unknown
     * conversation, `notEditable` when one of ours has not left yet.
     * @param {ConversationId} id
     * @param {MessageId[]} messages
     * @returns {number}
     */
    deleteLocal(id, messages) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_deleteLocal(this.__wbg_ptr, ptr0, len0, messages);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return ret[0] >>> 0;
    }
    /**
     * @param {CallId} call
     * @param {MemberRef} member
     * @returns {Promise<void>}
     */
    denyFromCall(call, member) {
        const ptr0 = passStringToWasm0(call, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_denyFromCall(this.__wbg_ptr, ptr0, len0, member);
        return ret;
    }
    /**
     * @returns {DeviceSettings}
     */
    deviceSettings() {
        const ret = wasm.qxpclient_deviceSettings(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Diagnostic counters (no secret, no content).
     * @returns {Diagnostics}
     */
    diagnostics() {
        const ret = wasm.qxpclient_diagnostics(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The versions of a message, oldest first: the original text, then
     * each edit. Rejects `notFound` for a message this conversation does
     * not have.
     * @param {ConversationId} id
     * @param {MessageId} message
     * @returns {MessageVersion[]}
     */
    editHistory(id, message) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(message, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_editHistory(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Recently used emoji (most recent first, at most 24) and the skin
     * tone (0 default, 1 to 5).
     * @returns {EmojiPrefs}
     */
    emojiPrefs() {
        const ret = wasm.qxpclient_emojiPrefs(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The conversation's disappearing-message timer as its menu shows
     * it (our last change, even before the feed orders it). Rejects
     * `notFound` for an unknown conversation.
     * @param {ConversationId} id
     * @returns {ExpiryTimer}
     */
    expiryTimer(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_expiryTimer(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The root key sealed under `passphrase` (owner only).
     * @param {string} channel
     * @param {string} passphrase
     * @returns {Uint8Array}
     */
    exportChannelRootKey(channel, passphrase) {
        const ptr0 = passStringToWasm0(channel, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(passphrase, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_exportChannelRootKey(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v3;
    }
    /**
     * @returns {MediaBlob[]}
     */
    exportMediaBlobs() {
        const ret = wasm.qxpclient_exportMediaBlobs(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Pages of the message store changed since the last call: write each
     * `bytes` under (`conversation`, `index`) in the vault, delete the
     * entry when `bytes` is absent. Call it with `exportState()`.
     * @returns {MessagePageBlob[]}
     */
    exportMessagePages() {
        const ret = wasm.qxpclient_exportMessagePages(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * State to persist (encrypt it before storing).
     * @returns {Uint8Array}
     */
    exportState() {
        const ret = wasm.qxpclient_exportState(this.__wbg_ptr);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {boolean}
     */
    feedConnected() {
        const ret = wasm.qxpclient_feedConnected(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * The verified feed as followed.
     * @returns {FeedHeadView}
     */
    feedHeadView() {
        const ret = wasm.qxpclient_feedHeadView(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Feed silence (ms) after which the worker reconnects: 16 min, since
     * the browser never shows the Poste's pings. Count the silence
     * across `syncFeed` calls: a frame arrived when
     * `diagnostics().feedCounts.frames` grew.
     * @returns {number}
     */
    feedIdleTimeoutMs() {
        const ret = wasm.qxpclient_feedIdleTimeoutMs(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * A split view of the feed was seen and not acknowledged: the feed is
     * not followed until `acknowledgeFeedSplitView`.
     * @returns {boolean}
     */
    feedSplitView() {
        const ret = wasm.qxpclient_feedSplitView(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * A tap on "Download" (or "Retry").
     * @param {MessageId} id
     * @param {MediaPart} part
     */
    fetchAttachment(id, part) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_fetchAttachment(this.__wbg_ptr, ptr0, len0, part);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Fetches a contact's voice hello when the user plays it; resolves to
     * its `MediaId`, opened with `openMediaPiece`. Rejects `notFound` for
     * an unknown conversation or a contact without one, `invalid` when
     * the object is not the recording announced.
     * @param {ConversationId} id
     * @returns {MediaId}
     */
    fetchVoiceHello(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_fetchVoiceHello(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Fingerprint of the identity key, for the devices of the household
     * only: contacts compare per-conversation safety numbers and
     * never see this key.
     * @returns {string}
     */
    fingerprint() {
        let deferred2_0;
        let deferred2_1;
        try {
            const ret = wasm.qxpclient_fingerprint(this.__wbg_ptr);
            var ptr1 = ret[0];
            var len1 = ret[1];
            if (ret[3]) {
                ptr1 = 0; len1 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred2_0 = ptr1;
            deferred2_1 = len1;
            return getStringFromWasm0(ptr1, len1);
        } finally {
            wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * The oldest message not seen yet (see `markRead`): the "new
     * messages" divider goes above it. Undefined when nothing is unread.
     * @param {ConversationId} id
     * @returns {MessageId | undefined}
     */
    firstUnread(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_firstUnread(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {Promise<void>}
     */
    flushPending() {
        const ret = wasm.qxpclient_flushPending(this.__wbg_ptr);
        return ret;
    }
    /**
     * Follows the channel a link (`https://<server>/ch/#channel=<id>`) or
     * a bare id names; resolves to its id. `invalid` for a bad link or a
     * root key that does not match, `tooLarge` at 64 channels.
     * @param {string} link
     * @returns {Promise<string>}
     */
    followChannel(link) {
        const ptr0 = passStringToWasm0(link, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_followChannel(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * The user-created channels followed, in the order they were followed.
     * @returns {ChannelStatusView[]}
     */
    followedChannels() {
        const ret = wasm.qxpclient_followedChannels(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Forgets a device removed from the household.
     * @param {Uint8Array} signature_key
     */
    forgetHouseholdDevice(signature_key) {
        const ptr0 = passArray8ToWasm0(signature_key, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.qxpclient_forgetHouseholdDevice(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * Whether a message can be forwarded and what `forwardMessage` needs
     * for it: `{ file, thumbnail }`. `file`: its bytes are required and
     * it goes to one-to-one conversations only; `thumbnail`: it has a
     * preview, whose bytes may be given too. Rejects `notFound` (no such
     * message, its time is over, a conversation we are no longer in) or
     * `invalid` (not a text or a file: deleted, a poll, a timer line,
     * unsupported content; or a view-once file): hide "Forward".
     * @param {MessageId} id
     * @returns {ForwardInfo}
     */
    forwardInfo(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_forwardInfo(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Forwards one message to 1 to 8 distinct conversations; resolves
     * with one `{ source, conversation, message }` per conversation, in
     * the order given. For a file pass `bytes` (its whole plaintext) and,
     * to keep its preview, `thumbnail`; for a text pass neither. To
     * forward several messages, call it once per message, oldest first.
     *
     * Everything is checked before anything is sent. Rejects `invalid`
     * (no target, a target twice, a message that cannot be forwarded, a
     * file without bytes, bytes with a text, a preview for a file that
     * has none), `tooLarge` (more than 8 targets, or more file copies
     * than the 16 uploads that may run at once), `notFound` (the message,
     * or a target that is not one of our conversations or a group we
     * left), `unauthorized` (bytes that are not the file's), `blocked`,
     * `conflict` (a locked group where we hold no role), `unsupported`
     * (a file for a group).
     * @param {MessageId} id
     * @param {ConversationId[]} targets
     * @param {Uint8Array | null} [bytes]
     * @param {Uint8Array | null} [thumbnail]
     * @returns {ForwardedMessage[]}
     */
    forwardMessage(id, targets, bytes, thumbnail) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayJsValueToWasm0(targets, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        var ptr2 = isLikeNone(bytes) ? 0 : passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        var len2 = WASM_VECTOR_LEN;
        var ptr3 = isLikeNone(thumbnail) ? 0 : passArray8ToWasm0(thumbnail, wasm.__wbindgen_malloc);
        var len3 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_forwardMessage(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        return ret;
    }
    /**
     * Creates a client from the signed configuration (`signedConfig` of
     * `runtime-config.json`, base64-decoded) and the decrypted state.
     * Throws a `QxpError` when the configuration is refused (rollback,
     * expired, other log key, other configuration under the same number).
     * @param {Uint8Array} signed
     * @param {Uint8Array | null} [state]
     * @returns {QxpClient}
     */
    static fromSignedConfig(signed, state) {
        const ptr0 = passArray8ToWasm0(signed, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = isLikeNone(state) ? 0 : passArray8ToWasm0(state, wasm.__wbindgen_malloc);
        var len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_fromSignedConfig(ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return QxpClient.__wrap(ret[0]);
    }
    /**
     * The admin log, oldest first.
     * @param {ConversationId} id
     * @returns {AdminLogEntry[]}
     */
    groupAdminLog(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupAdminLog(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Members banned from a group.
     * @param {ConversationId} id
     * @returns {MemberRef[]}
     */
    groupBans(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupBans(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The group id a joiner needs for `groupKeyPackage`.
     * @param {ConversationId} id
     * @returns {Uint8Array}
     */
    groupId(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupId(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v2;
    }
    /**
     * The description and the image of a group (`image`: a media cache
     * entry for `openMedia`, absent while it is fetched; `groupChanged`
     * once it is), and whether we may change them. Throws `notFound`.
     * @param {ConversationId} id
     * @returns {GroupInfoView}
     */
    groupInfo(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupInfo(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Takes the invitations of the last ordered add, in the order of its
     * KeyPackages: hand each to its joiner.
     * @param {ConversationId} id
     * @returns {Uint8Array[]}
     */
    groupInvitations(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupInvitations(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Our open invite links (not revoked, expired or used up).
     * @param {ConversationId} id
     * @returns {InviteLinkView[]}
     */
    groupInviteLinks(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupInviteLinks(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Requests waiting for our decision.
     * @param {ConversationId} id
     * @returns {JoinRequestView[]}
     */
    groupJoinRequests(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupJoinRequests(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * A KeyPackage to be added to the group `groupId` (a fresh contact
     * key and device leaf for that group only), carrying the name the
     * user chose for that group.
     * @param {Uint8Array} group_id
     * @param {string} display_name
     * @returns {Uint8Array}
     */
    groupKeyPackage(group_id, display_name) {
        const ptr0 = passArray8ToWasm0(group_id, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(display_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupKeyPackage(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v3;
    }
    /**
     * Groups of this client.
     * @returns {GroupView[]}
     */
    groupList() {
        const ret = wasm.qxpclient_groupList(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Names of the members and of former members the admin log names,
     * as `[member, name]` pairs.
     * @param {ConversationId} id
     * @returns {[MemberRef, string][]}
     */
    groupLogNames(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupLogNames(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Badges the members show in the group, verified now: `[member,
     * names]` pairs, members without any left out.
     * @param {ConversationId} id
     * @returns {[MemberRef, string[]][]}
     */
    groupMemberBadges(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupMemberBadges(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Words of the group's member list in the current epoch, for
     * members to compare out of band.
     * @param {ConversationId} id
     * @returns {MemberListFingerprint}
     */
    groupMemberListFingerprint(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupMemberListFingerprint(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The safety number shared with a group member (60 digits).
     * @param {ConversationId} id
     * @param {MemberRef} who
     * @returns {string}
     */
    groupMemberSafetyNumber(id, who) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.qxpclient_groupMemberSafetyNumber(this.__wbg_ptr, ptr0, len0, who);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    /**
     * The same safety number as 8 words.
     * @param {ConversationId} id
     * @param {MemberRef} who
     * @returns {string[]}
     */
    groupMemberSafetyWords(id, who) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupMemberSafetyWords(this.__wbg_ptr, ptr0, len0, who);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayJsValueFromWasm0(ret[0], ret[1]);
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * Members of a group with their roles.
     * @param {ConversationId} id
     * @returns {GroupMemberView[]}
     */
    groupMembers(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupMembers(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The policy of the group's current epoch.
     * @param {ConversationId} id
     * @returns {GroupPolicyView}
     */
    groupPolicy(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_groupPolicy(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Leaves the call: the Studio first, then the hang-up message.
     * @param {CallId} call
     * @returns {Promise<void>}
     */
    hangUp(call) {
        const ptr0 = passStringToWasm0(call, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_hangUp(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Stops showing a badge to this contact (a new profile without it).
     * @param {ConversationId} id
     * @param {string} badge
     * @returns {Promise<void>}
     */
    hideBadge(id, badge) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(badge, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_hideBadge(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Stops showing a badge to the group.
     * @param {ConversationId} id
     * @param {string} name
     * @returns {Promise<void>}
     */
    hideGroupBadge(id, name) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_hideGroupBadge(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Adds a certified household device to a conversation; returns the
     * Welcome it joins with once the commit is ordered.
     * @param {ConversationId} id
     * @param {Uint8Array} key_package
     * @returns {Promise<Uint8Array>}
     */
    householdAddDevice(id, key_package) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(key_package, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdAddDevice(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Certifies the keys a household device asked for; `requester` is its
     * household signature key. Returns the certificates payload.
     * @param {Uint8Array} requester
     * @param {Uint8Array} request
     * @returns {Promise<Uint8Array>}
     */
    householdCertify(requester, request) {
        const ptr0 = passArray8ToWasm0(requester, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(request, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdCertify(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * The user's devices for the "my devices" page.
     * @returns {HouseholdDeviceView[]}
     */
    householdDevices() {
        const ret = wasm.qxpclient_householdDevices(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * New device: the key requests for the conversations offered.
     * @param {Uint8Array[]} offers
     * @returns {Uint8Array[]}
     */
    householdEnrol(offers) {
        const ret = wasm.qxpclient_householdEnrol(this.__wbg_ptr, offers);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * New device: takes the certificates and returns the KeyPackages.
     * @param {Uint8Array} certificates
     * @returns {Uint8Array[]}
     */
    householdEnrolled(certificates) {
        const ptr0 = passArray8ToWasm0(certificates, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdEnrolled(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Applies a transfer from another household device; returns how many
     * messages it carried.
     * @param {Uint8Array} message
     * @returns {Promise<number>}
     */
    householdImport(message) {
        const ptr0 = passArray8ToWasm0(message, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdImport(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * New device: joins a conversation from its Welcome and
     * key-transparency state; returns the conversation.
     * @param {Uint8Array} welcome
     * @param {Uint8Array} transparency
     * @returns {ConversationId}
     */
    householdJoin(welcome, transparency) {
        let deferred4_0;
        let deferred4_1;
        try {
            const ptr0 = passArray8ToWasm0(welcome, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passArray8ToWasm0(transparency, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            const ret = wasm.qxpclient_householdJoin(this.__wbg_ptr, ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    /**
     * Device of the account, after `householdPairChoose`: adds the new
     * device to the household and sends its Welcome; `false` while its
     * KeyPackage is not written yet. `ownName` names this device.
     * @param {string} own_name
     * @returns {Promise<boolean>}
     */
    householdLinkFinish(own_name) {
        const ptr0 = passStringToWasm0(own_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdLinkFinish(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * New device, after `householdPairConfirm`: `true` once it joined the
     * household (it then lists itself and the device of the account).
     * @param {string} own_name
     * @returns {Promise<boolean>}
     */
    householdLinkJoined(own_name) {
        const ptr0 = passStringToWasm0(own_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdLinkJoined(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Conversations offered to a new household device, one payload per
     * batch.
     * @returns {Uint8Array[]}
     */
    householdOffer() {
        const ret = wasm.qxpclient_householdOffer(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Authority device: the user picked code `index`; a wrong one ends
     * the pairing (`authFailed`).
     * @param {number} index
     * @returns {Promise<void>}
     */
    householdPairChoose(index) {
        const ret = wasm.qxpclient_householdPairChoose(this.__wbg_ptr, index);
        return ret;
    }
    /**
     * New device: the code to show, once the authority device answered.
     * @returns {Promise<string | undefined>}
     */
    householdPairCode() {
        const ret = wasm.qxpclient_householdPairCode(this.__wbg_ptr);
        return ret;
    }
    /**
     * Authority device: the three codes to offer once the new device
     * answered; `undefined` while it has not.
     * @returns {string[] | undefined}
     */
    householdPairCodes() {
        const ret = wasm.qxpclient_householdPairCodes(this.__wbg_ptr);
        return ret;
    }
    /**
     * New device: the user saw the same code on both devices.
     */
    householdPairConfirm() {
        const ret = wasm.qxpclient_householdPairConfirm(this.__wbg_ptr);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * New device: `true` once it joined the household group.
     * @returns {Promise<boolean>}
     */
    householdPairJoin() {
        const ret = wasm.qxpclient_householdPairJoin(this.__wbg_ptr);
        return ret;
    }
    /**
     * Authority device: the new device's household KeyPackage, once
     * written.
     * @returns {Uint8Array | undefined}
     */
    householdPairKeyPackage() {
        const ret = wasm.qxpclient_householdPairKeyPackage(this.__wbg_ptr);
        return ret;
    }
    /**
     * New device: uses the code typed by the user.
     * @param {string} code
     * @param {string} name
     * @returns {Promise<void>}
     */
    householdPairScan(code, name) {
        const ptr0 = passStringToWasm0(code, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdPairScan(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Authority device: starts pairing a new device; returns the code to
     * show (at most three pairings in ten minutes).
     * @param {string} name
     * @returns {string}
     */
    householdPairStart(name) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.qxpclient_householdPairStart(this.__wbg_ptr, ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    /**
     * Authority device: sends the household group's Welcome.
     * @param {Uint8Array} welcome
     * @returns {Promise<void>}
     */
    householdPairWelcome(welcome) {
        const ptr0 = passArray8ToWasm0(welcome, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdPairWelcome(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Household device: commits the new certificate of our leaf.
     * @param {ConversationId} id
     * @param {Uint8Array} granted
     * @returns {Promise<void>}
     */
    householdRecertified(id, granted) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(granted, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdRecertified(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Household device: the request for a new certificate of our leaf
     * after the contact key rotated.
     * @param {ConversationId} id
     * @returns {Uint8Array}
     */
    householdRecertifyRequest(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdRecertifyRequest(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v2;
    }
    /**
     * Certifies again, under the current contact key, the leaf a household
     * device holds in a conversation whose key rotated since; returns the
     * certificates payload.
     * @param {Uint8Array} requester
     * @param {Uint8Array} request
     * @returns {Promise<Uint8Array>}
     */
    householdRecertify(requester, request) {
        const ptr0 = passArray8ToWasm0(requester, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(request, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdRecertify(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Device of the account: revokes device `id` (`HouseholdDeviceView.id`).
     * `foreignIdentity` on a device without the account's identity key,
     * `invalid` for this device, `notFound` for an unknown id.
     * @param {string} id
     * @returns {Promise<void>}
     */
    householdRevoke(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdRevoke(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * The household's Guichet session as a household message for the
     * other devices.
     * @returns {Uint8Array}
     */
    householdSession() {
        const ret = wasm.qxpclient_householdSession(this.__wbg_ptr);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * Uploads the address book, settings and last 7 days for a new
     * household device; returns the household message that points to it.
     * Paced (a random start within ten minutes, 2 MiB a minute) unless
     * `now`: the call returns once every chunk is up.
     * @param {string} source
     * @param {boolean} now
     * @returns {Promise<Uint8Array>}
     */
    householdTransfer(source, now) {
        const ptr0 = passStringToWasm0(source, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdTransfer(this.__wbg_ptr, ptr0, len0, now);
        return ret;
    }
    /**
     * Key-transparency state of a conversation, sent with the Welcome of
     * a household device added to it.
     * @param {ConversationId} id
     * @returns {Uint8Array}
     */
    householdTransparency(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_householdTransparency(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v2;
    }
    /**
     * Loads one page blob written by `exportMessagePages` (every stored
     * page, after `new QxpClient`, before anything else).
     * @param {Uint8Array} bytes
     */
    importMessagePage(bytes) {
        const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_importMessagePage(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * The messages of a conversation that came from another device of the
     * user when this one was linked (shown among the others, marked as
     * imported); `undefined` when none is kept.
     * @param {ConversationId} id
     * @returns {ImportedHistoryView | undefined}
     */
    importedHistory(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_importedHistory(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Invites contacts to a group: each gets the invitation in its
     * one-to-one conversation and joins with it.
     * @param {ConversationId} id
     * @param {string[]} contacts
     * @returns {Promise<void>}
     */
    inviteContactsToGroup(id, contacts) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayJsValueToWasm0(contacts, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_inviteContactsToGroup(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * @returns {boolean}
     */
    isDirty() {
        const ret = wasm.qxpclient_isDirty(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {boolean}
     */
    isLoggedIn() {
        const ret = wasm.qxpclient_isLoggedIn(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Asks to join the group of an invite link; resolves to the group's
     * title. The group appears (`contactAdded`) once an admin accepts.
     * @param {string} link
     * @param {string} display_name
     * @returns {Promise<string>}
     */
    joinGroupByLink(link, display_name) {
        const ptr0 = passStringToWasm0(link, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(display_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_joinGroupByLink(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Joins from an invitation made by `groupInvitations` of a member.
     * @param {Uint8Array} invitation
     * @param {string} name
     * @returns {ConversationId}
     */
    joinGroup(invitation, name) {
        const ptr0 = passArray8ToWasm0(invitation, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_joinGroup(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Opens the voice room of a group (it never rings); resolves with its
     * call id. Then `connectCall`. A call that ends with `roomChanged` is
     * joined again the same way.
     * @param {ConversationId} id
     * @returns {CallId}
     */
    joinRoom(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_joinRoom(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Looks the peer's device certificates up now (maintenance also does
     * it at random times).
     * @param {ConversationId} id
     * @returns {PeerDevices}
     */
    ktCheckPeerDevices(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_ktCheckPeerDevices(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Asks to leave a group; any member commits it.
     * @param {ConversationId} id
     * @returns {Promise<void>}
     */
    leaveGroup(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_leaveGroup(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * As `importMessagePage`, for a page of the vault: without `bytes`
     * when the vault could not open it. A page that cannot be read costs
     * its own messages only and is never written over; `storeRepairs()`
     * counts it.
     * @param {ConversationId} id
     * @param {number} index
     * @param {Uint8Array | null} [bytes]
     */
    loadMessagePage(id, index, bytes) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = isLikeNone(bytes) ? 0 : passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        var len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_loadMessagePage(this.__wbg_ptr, ptr0, len0, index, ptr1, len1);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * One vault blob of a stalled upload; `undefined` when the vault no
     * longer has it (the upload is given up). Rejects `notFound` once the
     * upload was cancelled or stopped: go on with the next one.
     * @param {MessageId} id
     * @param {MediaId} media
     * @param {number} piece
     * @param {Uint8Array | null} [blob]
     */
    loadUploadPiece(id, media, piece, blob) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(media, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        var ptr2 = isLikeNone(blob) ? 0 : passArray8ToWasm0(blob, wasm.__wbindgen_malloc);
        var len2 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_loadUploadPiece(this.__wbg_ptr, ptr0, len0, ptr1, len1, piece, ptr2, len2);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @param {string} login
     * @param {string} password
     * @returns {Promise<void>}
     */
    login(login, password) {
        const ptr0 = passStringToWasm0(login, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(password, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_login(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * @returns {string | undefined}
     */
    login_name() {
        const ret = wasm.qxpclient_login_name(this.__wbg_ptr);
        let v1;
        if (ret[0] !== 0) {
            v1 = getStringFromWasm0(ret[0], ret[1]);
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
    }
    /**
     * Background work: token refills at a random time,
     * queued deposits, gossip proofs. Call it every few seconds while the
     * client runs; cheap when nothing is due.
     * @returns {Promise<void>}
     */
    maintenance() {
        const ret = wasm.qxpclient_maintenance(this.__wbg_ptr);
        return ret;
    }
    /**
     * Marks a conversation read from the chat list. No read receipt is
     * sent, whatever the settings say.
     * @param {ConversationId} id
     */
    markChatRead(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_markChatRead(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * The conversation (one-to-one or group) is on screen up to `upTo`,
     * a message of someone else: it and what came before stop counting
     * as unread. With read receipts on, one receipt leaves a few seconds
     * later from `maintenance()`; nothing is sent with them off. Call it
     * only while the page is visible. Rejects `notFound` for an unknown
     * message, `invalid` for one of ours, `blocked` for a blocked contact.
     * @param {ConversationId} id
     * @param {MessageId} up_to
     */
    markRead(id, up_to) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(up_to, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_markRead(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * How many entries the history keeps; the oldest gives way.
     * @returns {number}
     */
    static maxCallLog() {
        const ret = wasm.qxpclient_maxCallLog();
        return ret >>> 0;
    }
    /**
     * How many pinned messages a conversation shows.
     * @returns {number}
     */
    static maxPins() {
        const ret = wasm.qxpclient_maxPins();
        return ret >>> 0;
    }
    /**
     * Who has received and read one of our messages, with the time this
     * device learned it. Throws `notFound` for an unknown message,
     * `invalid` for a message of someone else.
     * @param {ConversationId} id
     * @param {MessageId} message
     * @returns {MessageInfo}
     */
    messageInfo(id, message) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(message, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_messageInfo(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Messages of a conversation, oldest first.
     * @param {ConversationId} id
     * @returns {MessageView[]}
     */
    messageList(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_messageList(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * At most `limit` (1 to 200) messages older than `before` (the newest
     * when absent), oldest first.
     * @param {ConversationId} id
     * @param {PageRequest} request
     * @returns {MessageView[]}
     */
    messagePage(id, request) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_messagePage(this.__wbg_ptr, ptr0, len0, request);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Deletes messages for everyone, as a moderator.
     * @param {ConversationId} id
     * @param {MessageId[]} targets
     * @returns {Promise<void>}
     */
    moderatorDelete(id, targets) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_moderatorDelete(this.__wbg_ptr, ptr0, len0, targets);
        return ret;
    }
    /**
     * Asks every other member to turn its microphone off (a request).
     * @param {CallId} call
     * @returns {Promise<void>}
     */
    muteAllInCall(call) {
        const ptr0 = passStringToWasm0(call, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_muteAllInCall(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Mutes a member until `untilMs` (`null`: unmute). For "until
     * unmuted" pass `Number.MAX_SAFE_INTEGER`.
     * @param {ConversationId} id
     * @param {MemberRef} member
     * @param {number | null} [until_ms]
     * @returns {Promise<void>}
     */
    muteGroupMember(id, member, until_ms) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_muteGroupMember(this.__wbg_ptr, ptr0, len0, member, !isLikeNone(until_ms), isLikeNone(until_ms) ? 0 : until_ms);
        return ret;
    }
    /**
     * Creates a client from its JSON configuration and an optional state
     * previously returned by `exportState` (already decrypted).
     * Throws a `QxpError`: `invalid` for a malformed configuration,
     * `stateCorrupted` for a state that cannot be opened.
     * @param {string} config_json
     * @param {Uint8Array | null} [state]
     */
    constructor(config_json, state) {
        const ptr0 = passStringToWasm0(config_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = isLikeNone(state) ? 0 : passArray8ToWasm0(state, wasm.__wbindgen_malloc);
        var len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_new(ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        QxpClientFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * The next instant of the grid `lastMs + k * periodMs` at which
     * `maintenance` has work, or the drawn time of a shaped send if that
     * comes first; `undefined` when logged out.
     * @param {number} last_ms
     * @param {number} period_ms
     * @returns {number | undefined}
     */
    nextMaintenanceTick(last_ms, period_ms) {
        const ret = wasm.qxpclient_nextMaintenanceTick(this.__wbg_ptr, last_ms, period_ms);
        return ret[0] === 0 ? undefined : ret[1];
    }
    /**
     * Time (ms) until the connection of the next slot opens (0 without a
     * feed connection). A `syncFeed` running then opens it; a worker that
     * pauses the feed resumes it by that time.
     * @returns {number}
     */
    nextRotationMs() {
        const ret = wasm.qxpclient_nextRotationMs(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The next of our uploads whose bytes this session must read again, or
     * `undefined`. Call it before the transfers, store the state, then pass
     * every vault blob of `full`, then of `thumbnail`, in order, to
     * `loadUploadPiece`; then ask again.
     * @returns {StalledUpload | undefined}
     */
    nextStalledUpload() {
        const ret = wasm.qxpclient_nextStalledUpload(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Puts `emoji` first in the recently used list. Throws `invalid`
     * unless it is exactly one fully-qualified RGI emoji.
     * @param {string} emoji
     * @returns {EmojiPrefs}
     */
    noteEmojiUsed(emoji) {
        const ptr0 = passStringToWasm0(emoji, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_noteEmojiUsed(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Records a device of the household by its household signature key.
     * @param {Uint8Array} signature_key
     * @param {string} name
     * @param {boolean} this_device
     */
    noteHouseholdDevice(signature_key, name, this_device) {
        const ptr0 = passArray8ToWasm0(signature_key, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_noteHouseholdDevice(this.__wbg_ptr, ptr0, len0, ptr1, len1, this_device);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Our one SDP offer to the media relay; its answer comes in a
     * `callRelay` event (`kind: "answer"`).
     * @param {string} sdp
     * @returns {Promise<void>}
     */
    offerCallMedia(sdp) {
        const ptr0 = passStringToWasm0(sdp, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_offerCallMedia(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Asks the media relay for a media session over `transport`
     * (`"direct"` when left out, once the IP notice was shown, or
     * `"tor"`): TURN credentials come in a `callRelay` event
     * (`kind: "turn"`), the native stream token for `"tor"`.
     * @param {CallTransport | undefined} transport
     * @returns {Promise<void>}
     */
    openCallMedia(transport) {
        var ptr0 = isLikeNone(transport) ? 0 : passStringToWasm0(transport, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        var len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_openCallMedia(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Opens the reader connection (one subscription token): what was
     * posted since the last verified head comes first, then new posts
     * live. Rejects with `state` while a split view is not acknowledged.
     * @param {string | undefined} channel
     * @returns {Promise<void>}
     */
    openChannel(channel) {
        const ret = wasm.qxpclient_openChannel(this.__wbg_ptr, channel);
        return ret;
    }
    /**
     * The plaintext of piece `piece` of a `ready` part (or of a
     * downloading one, below `stream.readable`) from its vault blob, in
     * any order; pass `undefined` when the vault no longer has the blob
     * (the part can then be fetched again). Rejects `notFound` for a piece
     * not there yet: wait for the next `attachment` event.
     * @param {MediaId} id
     * @param {number} piece
     * @param {Uint8Array | null} [blob]
     * @returns {Uint8Array}
     */
    openMediaPiece(id, piece, blob) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = isLikeNone(blob) ? 0 : passArray8ToWasm0(blob, wasm.__wbindgen_malloc);
        var len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_openMediaPiece(this.__wbg_ptr, ptr0, len0, piece, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v3;
    }
    /**
     * Pending deposits not yet seen in the verified feed.
     * @returns {number}
     */
    pendingDeposits() {
        const ret = wasm.qxpclient_pendingDeposits(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Pins `message` for everyone in the conversation; pinning one
     * already pinned moves it first. One-to-one: both sides may pin and
     * the pin shows once the feed ordered it (`messageChanged`). Group:
     * owner, admins and moderators only (`canPinMessages`), shown at
     * once. Rejects `notFound` (conversation or message not here, or
     * deleted), `tooLarge` (`maxPins` messages pinned), `conflict` (our
     * role may not), `blocked`.
     * @param {ConversationId} id
     * @param {MessageId} message
     * @returns {Promise<void>}
     */
    pinMessage(id, message) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(message, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_pinMessage(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * The pinned messages of a conversation, the last pinned first, at
     * most `maxPins`. Read it again on `messageChanged`, `messageExpired`
     * and `groupChanged` of the conversation. Rejects `notFound` for an
     * unknown conversation.
     * @param {ConversationId} id
     * @returns {MessageView[]}
     */
    pinnedMessages(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_pinnedMessages(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * A poll with its tally (refresh on `pollUpdated`).
     * @param {ConversationId} id
     * @param {MessageId} poll
     * @returns {PollView}
     */
    pollView(id, poll) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(poll, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_pollView(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Makes the next group's leaf ahead (about 1 s in WASM, one SLH-DSA
     * signature), so `createGroup` returns at once; call it when the user
     * starts making a group. No-op when one is ready for today.
     */
    prepareGroup() {
        const ret = wasm.qxpclient_prepareGroup(this.__wbg_ptr);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * The group of an invite link, without asking to join: title, kind,
     * approval, uses and last day. Spends one read of the link's card.
     * @param {string} link
     * @returns {GroupLinkPreview}
     */
    previewGroupLink(link) {
        const ptr0 = passStringToWasm0(link, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_previewGroupLink(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Whether the user still has to choose a privacy profile on this
     * device, before any conversation is shown.
     * @returns {boolean}
     */
    profileChoiceDue() {
        const ret = wasm.qxpclient_profileChoiceDue(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Our profile; an expired status is absent. Badges are `badgeList`.
     * @returns {Profile}
     */
    profile() {
        const ret = wasm.qxpclient_profile(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The texts of one page blob, for an account whose state cannot be
     * opened (what can still be read is exported). Messages that have
     * disappeared since are left out.
     * @param {Uint8Array} bytes
     * @returns {ReadableMessage[]}
     */
    static readableMessages(bytes) {
        const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_readableMessages(ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    recoveryChangeSeen() {
        wasm.qxpclient_recoveryChangeSeen(this.__wbg_ptr);
    }
    /**
     * What became of recovery words (`RecoveryChange`), to show until
     * `recoveryChangeSeen`; `undefined`: nothing.
     * @returns {RecoveryChange | undefined}
     */
    recoveryChange() {
        const ret = wasm.qxpclient_recoveryChange(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Checks the typed-back words (`answers[i]` = word at
     * `confirm[i]`), then registers the phrase after a fresh login with
     * `password`. A wrong word rejects with `invalid`; `conflict`:
     * nothing changed and these words open nothing. After a network error
     * call it again with the same words. `"waiting"`: accepted, they take
     * effect after 72 hours.
     * @param {string} password
     * @param {string[]} answers
     * @returns {RecoveryConfirmed}
     */
    recoveryConfirm(password, answers) {
        const ptr0 = passStringToWasm0(password, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayJsValueToWasm0(answers, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_recoveryConfirm(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Draws the first 24 recovery words (kept in memory only until
     * confirmed; a new call replaces them). Never replaces words the
     * account has.
     * @returns {RecoveryChallenge}
     */
    recoveryGenerate() {
        const ret = wasm.qxpclient_recoveryGenerate(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Logs in with the recovery words on any device (also a fresh one) and
     * sets `newPassword`; every other session of the account is revoked.
     * Wrong words or an unknown login reject with `unauthorized`.
     * @param {string} login
     * @param {string} words
     * @param {string} new_password
     * @returns {Promise<void>}
     */
    recoveryLogin(login, words, new_password) {
        const ptr0 = passStringToWasm0(login, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(words, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(new_password, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_recoveryLogin(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        return ret;
    }
    /**
     * Draws 24 words that replace the present ones once confirmed: only
     * when the user asked for it.
     * @returns {RecoveryChallenge}
     */
    recoveryReplace() {
        const ret = wasm.qxpclient_recoveryReplace(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * True while the account has no recovery words (after
     * registration): show the mandatory recovery setup first.
     * @returns {boolean}
     */
    recoveryRequired() {
        const ret = wasm.qxpclient_recoveryRequired(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * True while the server has not said whether the account has recovery
     * words: never show them as set. `maintenance` asks again.
     * @returns {boolean}
     */
    recoveryUnknown() {
        const ret = wasm.qxpclient_recoveryUnknown(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Withdraws tokens in advance (e.g. at a random time).
     * @param {string} context
     * @param {number} count
     * @returns {Promise<number>}
     */
    refillTokens(context, count) {
        const ptr0 = passStringToWasm0(context, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_refillTokens(this.__wbg_ptr, ptr0, len0, count);
        return ret;
    }
    /**
     * `invite`: the 32 bytes of a personal invitation. A server
     * that registers by invite only refuses a sign-up without a valid one
     * with `remote:3` (`unauthorized`).
     * @param {string} login
     * @param {string} password
     * @param {string} display_name
     * @param {Uint8Array | null} [invite]
     * @returns {Promise<void>}
     */
    register(login, password, display_name, invite) {
        const ptr0 = passStringToWasm0(login, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(password, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(display_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        var ptr3 = isLikeNone(invite) ? 0 : passArray8ToWasm0(invite, wasm.__wbindgen_malloc);
        var len3 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_register(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        return ret;
    }
    /**
     * After a restore from the words: asks every contact of the backup
     * to take this device back in its conversation, under a new contact
     * key logged as our next generation. Returns how many were asked.
     * @returns {Promise<number>}
     */
    rejoinContacts() {
        const ret = wasm.qxpclient_rejoinContacts(this.__wbg_ptr);
        return ret;
    }
    /**
     * Removes a contact and its conversation from this device.
     * @param {ConversationId} id
     */
    removeContact(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_removeContact(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Removes a member: the call moves to keys it does not get.
     * @param {CallId} call
     * @param {MemberRef} member
     * @returns {Promise<void>}
     */
    removeFromCall(call, member) {
        const ptr0 = passStringToWasm0(call, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_removeFromCall(this.__wbg_ptr, ptr0, len0, member);
        return ret;
    }
    /**
     * Removes every device of a member.
     * @param {ConversationId} id
     * @param {MemberRef} member
     * @returns {Promise<void>}
     */
    removeGroupMember(id, member) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_removeGroupMember(this.__wbg_ptr, ptr0, len0, member);
        return ret;
    }
    /**
     * How to show a received file of `kind` (from its manifest): the whole
     * plaintext for an image, the first segment for video or audio. The
     * claimed MIME type and name play no part.
     * @param {FileKind} kind
     * @param {Uint8Array} bytes
     * @returns {RenderDecision}
     */
    renderDecision(kind, bytes) {
        const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_renderDecision(this.__wbg_ptr, kind, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Asks the relay to take our screen in a call joined without video;
     * its answer comes in a `callRelay` event (`kind: "screen"`).
     * @returns {Promise<void>}
     */
    requestCallScreen() {
        const ret = wasm.qxpclient_requestCallScreen(this.__wbg_ptr);
        return ret;
    }
    /**
     * Restores the backup of `words` (after `recoveryLogin` on a new
     * device): name, blocks, the address book to reconnect and, on a
     * device with no conversation yet, the identity key. Rejects with
     * `notFound` when there is no backup (backups then start), with
     * `unauthorized` when the words are neither the account's nor open one, and with
     * `rollback` when this device already saw a newer version.
     * @param {string} words
     * @returns {RestoredBackupView}
     */
    restoreBackup(words) {
        const ptr0 = passStringToWasm0(words, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_restoreBackup(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Revokes an invite link.
     * @param {ConversationId} id
     * @param {InviteId} invite
     * @returns {Promise<void>}
     */
    revokeGroupInvite(id, invite) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_revokeGroupInvite(this.__wbg_ptr, ptr0, len0, invite);
        return ret;
    }
    /**
     * New contact key in a conversation; the safety number changes.
     * @param {string} contact_id
     * @returns {Promise<void>}
     */
    rotateContactKey(contact_id) {
        const ptr0 = passStringToWasm0(contact_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_rotateContactKey(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Rotates the household session (after removing a device); returns
     * the household message for the devices that stay.
     * @returns {Promise<Uint8Array>}
     */
    rotateHouseholdSession() {
        const ret = wasm.qxpclient_rotateHouseholdSession(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {string} contact_id
     * @returns {string}
     */
    safetyNumber(contact_id) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passStringToWasm0(contact_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.qxpclient_safetyNumber(this.__wbg_ptr, ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    /**
     * Text of this conversation's safety-number QR code (render it).
     * @param {ConversationId} id
     * @returns {string}
     */
    safetyQr(id) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.qxpclient_safetyQr(this.__wbg_ptr, ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    /**
     * This conversation's safety number as 8 words (4 per side, the same
     * on both devices): show them in two rows of 4.
     * @param {ConversationId} id
     * @returns {string[]}
     */
    safetyWords(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_safetyWords(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayJsValueFromWasm0(ret[0], ret[1]);
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * This conversation's safety number in its three forms and the key it
     * is of, from one read.
     * @param {ConversationId} id
     * @returns {SafetyView}
     */
    safety(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_safety(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Every starred message of every conversation, the newest first: the
     * "Saved messages" view. One deleted for everyone, expired or view once
     * leaves the list. Read it again on `messageChanged` and `messageExpired`.
     * @returns {MessageView[]}
     */
    savedMessages() {
        const ret = wasm.qxpclient_savedMessages(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Local search: matching messages kept on this device, newest
     * first, and conversations whose contact name matches. Nothing leaves
     * the device. Throws `invalid` for a query over 256 bytes or a limit
     * outside 1 to 200, `notFound` for an unknown conversation.
     * @param {SearchQuery} query
     * @returns {SearchResults}
     */
    search(query) {
        const ret = wasm.qxpclient_search(this.__wbg_ptr, query);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Chooses the layer of each received stream (absent layer: stop it).
     * @param {StreamLayer[]} choices
     * @returns {Promise<void>}
     */
    selectLayers(choices) {
        const ret = wasm.qxpclient_selectLayers(this.__wbg_ptr, choices);
        return ret;
    }
    /**
     * @param {string} contact_id
     * @returns {Promise<void>}
     */
    selfUpdate(contact_id) {
        const ptr0 = passStringToWasm0(contact_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_selfUpdate(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Sends a file (and, for an image or a video, a preview of at most
     * 15 344 bytes): resolves with the message id at once, before any
     * upload. Then call `transferStep` until it returns false.
     * @param {ConversationId} id
     * @param {OutgoingAttachment} attachment
     * @param {Uint8Array} bytes
     * @param {Uint8Array | null} [thumbnail]
     * @returns {MessageId}
     */
    sendAttachment(id, attachment, bytes, thumbnail) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        var ptr2 = isLikeNone(thumbnail) ? 0 : passArray8ToWasm0(thumbnail, wasm.__wbindgen_malloc);
        var len2 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_sendAttachment(this.__wbg_ptr, ptr0, len0, attachment, ptr1, len1, ptr2, len2);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Same as `offerCallMedia`, under its earlier name.
     * @param {string} sdp
     * @returns {Promise<void>}
     */
    sendCallMediaOffer(sdp) {
        const ptr0 = passStringToWasm0(sdp, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_sendCallMediaOffer(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Session data (SDP, ICE restart) to one member, or to all of them
     * when `to` is absent; at most 12 232 bytes.
     * @param {Uint8Array} payload
     * @param {CallPeer | undefined} to
     * @returns {Promise<void>}
     */
    sendCallSignal(payload, to) {
        const ptr0 = passArray8ToWasm0(payload, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_sendCallSignal(this.__wbg_ptr, ptr0, len0, isLikeNone(to) ? Number.MAX_SAFE_INTEGER : (to) >>> 0);
        return ret;
    }
    /**
     * Asks for the key of a call this device has none of
     * (`callHostView().mustAsk`); `admitted` follows once a host let us in.
     * @param {CallId} call
     * @returns {Promise<void>}
     */
    sendJoinRequest(call) {
        const ptr0 = passStringToWasm0(call, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_sendJoinRequest(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Shows a reaction to the other members, once.
     * @param {CallReaction} reaction
     * @returns {Promise<void>}
     */
    sendReaction(reaction) {
        const ret = wasm.qxpclient_sendReaction(this.__wbg_ptr, reaction);
        return ret;
    }
    /**
     * As `send` for a text, marked silent; rejects `invalid` for any other
     * content.
     * @param {ConversationId} id
     * @param {OutgoingContent} content
     * @returns {MessageId}
     */
    sendSilently(id, content) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_sendSilently(this.__wbg_ptr, ptr0, len0, content);
        return ret;
    }
    /**
     * Sends a text; resolves with its message id (queued when offline or
     * without a token: the maintenance sends it). Kept until the web
     * client calls `send`.
     * @param {ConversationId} id
     * @param {string} text
     * @returns {MessageId}
     */
    sendTextTo(id, text) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_sendTextTo(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Sends content; resolves with its message id (queued when offline or
     * without a token: the maintenance sends it).
     * @param {ConversationId} id
     * @param {OutgoingContent} content
     * @returns {MessageId}
     */
    send(id, content) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_send(this.__wbg_ptr, ptr0, len0, content);
        return ret;
    }
    /**
     * Sets our avatar, or removes it with `undefined`: a WebP of at most
     * 512 × 512 pixels that fits one object (59 376 bytes); its metadata
     * is removed here. Throws `invalid` for anything but a well-formed
     * WebP, `tooLarge` past 512 pixels or one object, `unsupported` for
     * metadata that cannot be removed.
     * @param {Uint8Array | null} [image]
     */
    setAvatar(image) {
        var ptr0 = isLikeNone(image) ? 0 : passArray8ToWasm0(image, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setAvatar(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Arranges and colours our badges: at most 8, 3 beside the name,
     * colours 0 to 11. Throws `invalid` or `tooLarge` for anything else.
     * @param {BadgeLook} look
     */
    setBadgeLook(look) {
        const ret = wasm.qxpclient_setBadgeLook(this.__wbg_ptr, look);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Sets our banner, or removes it with `undefined`, like `setAvatar`:
     * a WebP of at most 1 024 × 512 pixels in one object (59 376 bytes).
     * Throws as `setAvatar`, `tooLarge` past 1 024 × 512.
     * @param {Uint8Array | null} [image]
     */
    setBanner(image) {
        var ptr0 = isLikeNone(image) ? 0 : passArray8ToWasm0(image, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setBanner(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Rejects `invalid` for a value that is not `CallSelfView`.
     * @param {CallSelfView} view
     */
    setCallSelfView(view) {
        const ret = wasm.qxpclient_setCallSelfView(this.__wbg_ptr, view);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Stores the flags of a conversation as given. Rejects `notFound`
     * for an unknown conversation, `invalid` for a nickname that is
     * empty, over 64 bytes, padded with spaces, holding a control
     * character, or set on a group.
     * @param {ConversationId} id
     * @param {ChatFlags} flags
     */
    setChatFlags(id, flags) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setChatFlags(this.__wbg_ptr, ptr0, len0, flags);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @param {ConversationId} id
     * @param {ConversationSettings} settings
     */
    setConversationSettings(id, settings) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setConversationSettings(this.__wbg_ptr, ptr0, len0, settings);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Rejects `invalid` when `mediaCacheMb` is outside 128 to 16 384.
     * @param {DeviceSettings} settings
     */
    setDeviceSettings(settings) {
        const ret = wasm.qxpclient_setDeviceSettings(this.__wbg_ptr, settings);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Throws `invalid` above 5.
     * @param {number} tone
     * @returns {EmojiPrefs}
     */
    setEmojiTone(tone) {
        const ret = wasm.qxpclient_setEmojiTone(this.__wbg_ptr, tone);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Sets the description (empty: none), at most 512 bytes. Rejects
     * `tooLarge`, `conflict` (our role may not manage the policy),
     * `notFound`.
     * @param {ConversationId} id
     * @param {string} description
     * @returns {Promise<void>}
     */
    setGroupDescription(id, description) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(description, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setGroupDescription(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Sets the image, or removes it with `undefined`: a WebP of at most
     * 512 × 512 pixels in one object, its metadata removed here; it is
     * put on the Poste before the change is sent. Rejects `conflict`
     * (checked first), `invalid`, `tooLarge`, `unsupported` as
     * `setAvatar`, and the Poste's errors.
     * @param {ConversationId} id
     * @param {Uint8Array | null} [image]
     * @returns {Promise<void>}
     */
    setGroupImage(id, image) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = isLikeNone(image) ? 0 : passArray8ToWasm0(image, wasm.__wbindgen_malloc);
        var len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setGroupImage(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Marks a group member verified, or not, on this device.
     * @param {ConversationId} id
     * @param {MemberRef} who
     * @param {boolean} verified
     */
    setGroupMemberVerified(id, who, verified) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setGroupMemberVerified(this.__wbg_ptr, ptr0, len0, who, verified);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Changes the policy fields given in one commit (effective when the
     * feed orders it).
     * @param {ConversationId} id
     * @param {GroupPolicyChange} change
     * @returns {Promise<void>}
     */
    setGroupPolicy(id, change) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setGroupPolicy(this.__wbg_ptr, ptr0, len0, change);
        return ret;
    }
    /**
     * Gives a member a role, or takes it back (`null`).
     * @param {ConversationId} id
     * @param {MemberRef} member
     * @param {GroupRole | null} role
     * @returns {Promise<void>}
     */
    setGroupRole(id, member, role) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setGroupRole(this.__wbg_ptr, ptr0, len0, member, role);
        return ret;
    }
    /**
     * Sets the disappearing-message timer of the group (one commit,
     * effective when the feed orders it).
     * @param {ConversationId} id
     * @param {ExpiryTimer} timer
     * @returns {Promise<void>}
     */
    setGroupTimer(id, timer) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setGroupTimer(this.__wbg_ptr, ptr0, len0, timer);
        return ret;
    }
    /**
     * Our microphone, camera, screen, deafened and hand flags, for the
     * other members.
     * @param {MediaFlags} media
     * @returns {Promise<void>}
     */
    setMediaState(media) {
        const ret = wasm.qxpclient_setMediaState(this.__wbg_ptr, media);
        return ret;
    }
    /**
     * Call at start (before `connectFeed`) and on every change of
     * `navigator.connection`.
     * @param {NetworkInfo} network
     */
    setNetwork(network) {
        const ret = wasm.qxpclient_setNetwork(this.__wbg_ptr, network);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * The conversation shown to the user (`undefined`: none). Only its
     * typing indicator is followed (`typingChanged` events).
     * @param {ConversationId | undefined} id
     */
    setOpenConversation(id) {
        var ptr0 = isLikeNone(id) ? 0 : passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        var len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setOpenConversation(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Stores our profile; each contact receives it at its own random time
     * within 30 minutes. Throws `invalid` for a field over its bound
     * (name 64 characters, bio 190 bytes, pronouns 32, status text 64,
     * 4 links of at most 128 bytes, `https` only, with a name of at most
     * 80), an empty name, a status expiry not within the next 30 days, a
     * kind of block listed twice, a link name that reads like another
     * address or a value that is not a `Profile`. `blocks` stand in the
     * order of the page; give back the `unknown` ones and `layout` as
     * read. Without a `voice` block the voice hello is erased.
     * @param {Profile} profile
     */
    setProfile(profile) {
        const ret = wasm.qxpclient_setProfile(this.__wbg_ptr, profile);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Stars or unstars `message` on this device: nothing is sent, the other
     * members never see it and no group role is needed. `messageChanged`
     * tells the interface to draw the message again; persist the state and
     * the message pages after it, so the vault keeps the star. Throws
     * `notFound` for an unknown conversation or message, a message deleted
     * for everyone, a timer line or view-once content. A mark that changes
     * nothing is a no-op.
     * @param {ConversationId} id
     * @param {MessageId} message
     * @param {boolean} saved
     */
    setSaved(id, message, saved) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(message, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setSaved(this.__wbg_ptr, ptr0, len0, ptr1, len1, saved);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Stores the settings as given (switches changed after a profile keep
     * the profile). Rejects `invalid` for a value that is not `Settings`.
     * @param {Settings} settings
     */
    setSettings(settings) {
        const ret = wasm.qxpclient_setSettings(this.__wbg_ptr, settings);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Marks a contact verified after the user compared the safety number
     * of `key` (the one `safety` gave), or not verified (no key). Throws
     * `conflict` when the contact's key changed since: show the new
     * number.
     * @param {ConversationId} id
     * @param {ContactKeyId | null} key
     */
    setVerified(id, key) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = isLikeNone(key) ? 0 : passStringToWasm0(key, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        var len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setVerified(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * Sets our voice hello, or removes it and its block with `undefined`:
     * a memo of `packVoice` of at most 15 s and exactly 48 wave heights.
     * A page without a `voice` block gets one, last. Throws `invalid` for
     * anything else, `tooLarge` past 15 s.
     * @param {Uint8Array | null} [memo]
     * @param {Uint8Array | null} [waveform]
     */
    setVoiceHello(memo, waveform) {
        var ptr0 = isLikeNone(memo) ? 0 : passArray8ToWasm0(memo, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        var ptr1 = isLikeNone(waveform) ? 0 : passArray8ToWasm0(waveform, wasm.__wbindgen_malloc);
        var len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_setVoiceHello(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @returns {Settings}
     */
    settings() {
        const ret = wasm.qxpclient_settings(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * One page of a conversation's shared media of one kind, newest
     * first; `next` is the `before` of the older page. Deleted and
     * expired messages and view-once files are left out, and a
     * conversation this account is not in gives an empty page. Reads the
     * local message store only: nothing leaves the device and no link is
     * fetched. Throws `invalid` for a limit outside 1 to 100, `notFound`
     * when `before` is no longer a message of the conversation.
     * @param {SharedMediaQuery} query
     * @returns {SharedMediaPage}
     */
    sharedMedia(query) {
        const ret = wasm.qxpclient_sharedMedia(this.__wbg_ptr, query);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Shows one of the account's badges (`badges()`, or `seniority`) to
     * this contact: a proof valid only in this conversation and from this
     * account's key in it, sent in a new profile. At most two badges per
     * conversation (`invalid` beyond); a badge the account does not hold
     * rejects with `notFound` or `unauthorized`.
     * @param {ConversationId} id
     * @param {string} badge
     * @returns {Promise<void>}
     */
    showBadge(id, badge) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(badge, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_showBadge(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Shows one of the account's badges to the group.
     * @param {ConversationId} id
     * @param {string} name
     * @returns {Promise<void>}
     */
    showGroupBadge(id, name) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_showGroupBadge(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Badges this device shows to the contact (sorted names).
     * @param {ConversationId} id
     * @returns {string[]}
     */
    shownBadges(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_shownBadges(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayJsValueFromWasm0(ret[0], ret[1]);
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * Badges this account shows in the group.
     * @param {ConversationId} id
     * @returns {string[]}
     */
    shownGroupBadges(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_shownGroupBadges(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayJsValueFromWasm0(ret[0], ret[1]);
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * Calls a group with a waiting room; only a host may (`conflict`
     * otherwise). Then `connectCall`.
     * @param {ConversationId} id
     * @param {CallMedia} media
     * @returns {CallId}
     */
    startCallWithWaitingRoom(id, media) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_startCallWithWaitingRoom(this.__wbg_ptr, ptr0, len0, media);
        return ret;
    }
    /**
     * Calls a contact or a group; resolves with the call id once the invitation is
     * queued (it leaves with the send delay). Then `connectCall`.
     * @param {ConversationId} id
     * @param {CallMedia} media
     * @returns {CallId}
     */
    startCall(id, media) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_startCall(this.__wbg_ptr, ptr0, len0, media);
        return ret;
    }
    /**
     * Goes live in the connected call: our sound (track 0) and camera
     * (track 1, `video_layers` simulcast layers, 0 for none) under signed
     * manifests.
     * @param {number} video_layers
     * @returns {Promise<void>}
     */
    startLive(video_layers) {
        const ret = wasm.qxpclient_startLive(this.__wbg_ptr, video_layers);
        return ret;
    }
    /**
     * Ends our broadcast; the call goes on.
     */
    stopLive() {
        const ret = wasm.qxpclient_stopLive(this.__wbg_ptr);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * What loading the message pages repaired and lost.
     * @returns {StoreRepairs}
     */
    storeRepairs() {
        const ret = wasm.qxpclient_storeRepairs(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Processes the Studio until it is silent for `idle_ms`. Resolves
     * `"continue"`, or `"ended"` once the call ended (the membership is
     * closed then), or `"none"` without a membership.
     * @param {number} idle_ms
     * @returns {"continue" | "ended" | "none"}
     */
    syncCall(idle_ms) {
        const ret = wasm.qxpclient_syncCall(this.__wbg_ptr, idle_ms);
        return ret;
    }
    /**
     * Processes the feed until it is silent for `idle_ms`. Returns
     * `"continue"`, or `"reconnect"` (the connection was dropped; wait
     * `reconnectDelay(attempt)` then call `connectFeed`).
     * @param {number} idle_ms
     * @returns {Promise<string>}
     */
    syncFeed(idle_ms) {
        const ret = wasm.qxpclient_syncFeed(this.__wbg_ptr, idle_ms);
        return ret;
    }
    /**
     * Events since the last call.
     * @returns {ClientEvent[]}
     */
    takeEvents() {
        const ret = wasm.qxpclient_takeEvents(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * A thread, oldest first: its first message when still kept, then
     * every reply in it. Rejects `notFound` for an unknown conversation.
     * @param {ConversationId} id
     * @param {MessageId} root
     * @returns {MessageView[]}
     */
    threadMessages(id, root) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(root, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_threadMessages(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Adds our reaction `emoji` on `target`, or removes it when we have
     * it; resolves with whether it is ours now. Rejects `notFound` for a
     * message this conversation does not have, `invalid` for an emoji
     * outside the allow-list or a 65th distinct emoji on the message.
     * @param {ConversationId} id
     * @param {MessageId} target
     * @param {Emoji} emoji
     * @returns {Promise<boolean>}
     */
    toggleReaction(id, target, emoji) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(target, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(emoji, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_toggleReaction(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        return ret;
    }
    /**
     * Moves one chunk; resolves true while more work is ready. Drain
     * `takeEvents` between calls for the progress.
     * @returns {Promise<boolean>}
     */
    transferStep() {
        const ret = wasm.qxpclient_transferStep(this.__wbg_ptr);
        return ret;
    }
    /**
     * Call on every keystroke in the composer: sends a typing signal at
     * most every 3 s; resolves with whether one was sent (never in the
     * Maximum profile, never queued).
     * @param {ConversationId} id
     * @returns {Promise<boolean>}
     */
    typing(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_typing(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Lifts bans.
     * @param {ConversationId} id
     * @param {MemberRef[]} members
     * @returns {Promise<void>}
     */
    unbanGroupMembers(id, members) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_unbanGroupMembers(this.__wbg_ptr, ptr0, len0, members);
        return ret;
    }
    /**
     * Lifts a block (messages received meanwhile are gone).
     * @param {ConversationId} id
     */
    unblock(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_unblock(this.__wbg_ptr, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * @param {string} channel
     * @returns {Promise<void>}
     */
    unfollowChannel(channel) {
        const ptr0 = passStringToWasm0(channel, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_unfollowChannel(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Unpins `message` for everyone in the conversation. Rejects as
     * `pinMessage`, without `tooLarge`.
     * @param {ConversationId} id
     * @param {MessageId} message
     * @returns {Promise<void>}
     */
    unpinMessage(id, message) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(message, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_unpinMessage(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        return ret;
    }
    /**
     * Unseen messages of the contact in every conversation, in contact
     * order (for badges and the page title).
     * @returns {UnreadCount[]}
     */
    unreadCounts() {
        const ret = wasm.qxpclient_unreadCounts(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Compares a scanned safety-number code with this conversation; a
     * match marks the contact verified, a mismatch is a failed check.
     * @param {ConversationId} id
     * @param {string} scanned
     * @returns {QrVerification}
     */
    verifyQr(id, scanned) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(scanned, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_verifyQr(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Our voice hello as recorded (for `voiceFrames`), if any.
     * @returns {Uint8Array | undefined}
     */
    voiceHello() {
        const ret = wasm.qxpclient_voiceHello(this.__wbg_ptr);
        let v1;
        if (ret[0] !== 0) {
            v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
    }
    /**
     * Votes (`choices`: bit set of option indices), replacing our earlier
     * vote.
     * @param {ConversationId} id
     * @param {MessageId} poll
     * @param {number} choices
     * @returns {Promise<void>}
     */
    votePoll(id, poll, choices) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passStringToWasm0(poll, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_votePoll(this.__wbg_ptr, ptr0, len0, ptr1, len1, choices);
        return ret;
    }
    /**
     * Reads the feed until something needs the worker, without polling:
     * `"quiet"` (frames came, the feed fell quiet: save and show the
     * events), `"maintenance"` (run `maintenance` now), `"woken"` (`wake`
     * resolved: a request waits), `"silent"` (nothing heard for
     * `feedIdleTimeoutMs`: close and reconnect) or `"reconnect"` (the
     * connection was dropped). `lastMaintenanceMs` and `periodMs`: the
     * grid on which the worker ran `maintenance` so far. An open channel
     * is read in the same wait: its posts end in `"quiet"` like frames,
     * and `"channel"` means its connection was closed (call `openChannel`
     * again after `reconnectDelay(attempt)`).
     * @param {number} quiet_ms
     * @param {number} last_maintenance_ms
     * @param {number} period_ms
     * @param {Promise<any>} wake
     * @returns {"quiet" | "maintenance" | "woken" | "silent" | "reconnect" | "channel"}
     */
    waitFeed(quiet_ms, last_maintenance_ms, period_ms, wake) {
        const ret = wasm.qxpclient_waitFeed(this.__wbg_ptr, quiet_ms, last_maintenance_ms, period_ms, wake);
        return ret;
    }
    /**
     * Joins the Studio of a call to watch a broadcast (Go Live): receive
     * only, and only frames under the broadcaster's verified manifests.
     * @param {CallId} call
     * @returns {Promise<void>}
     */
    watchCall(call) {
        const ptr0 = passStringToWasm0(call, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.qxpclient_watchCall(this.__wbg_ptr, ptr0, len0);
        return ret;
    }
    /**
     * Empties the cache; delete the blobs `exportMediaBlobs` then lists.
     */
    wipeMediaCache() {
        wasm.qxpclient_wipeMediaCache(this.__wbg_ptr);
    }
}
if (Symbol.dispose) QxpClient.prototype[Symbol.dispose] = QxpClient.prototype.free;

/**
 * Path of an account's badges (`badge` absent) or of one of them.
 * @param {string} login
 * @param {string | null} [badge]
 * @returns {string}
 */
export function adminAccountBadgesPath(login, badge) {
    let deferred3_0;
    let deferred3_1;
    try {
        const ptr0 = passStringToWasm0(login, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        var ptr1 = isLikeNone(badge) ? 0 : passStringToWasm0(badge, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        var len1 = WASM_VECTOR_LEN;
        const ret = wasm.adminAccountBadgesPath(ptr0, len0, ptr1, len1);
        deferred3_0 = ret[0];
        deferred3_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
    }
}

/**
 * The four signed headers of one admin request, valid one minute. `key`
 * is the operator key as `base64 admin.key`; nothing keeps it.
 * @param {string} key
 * @param {string} method
 * @param {string} path
 * @param {Uint8Array} body
 * @returns {Record<string, string>}
 */
export function adminSign(key, method, path, body) {
    const ptr0 = passStringToWasm0(key, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(method, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passStringToWasm0(path, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray8ToWasm0(body, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ret = wasm.adminSign(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Silence after which a feed connection is dead (ms): a worker that
 * reconnects on silence must wait at least this long.
 * @returns {number}
 */
export function feedIdleTimeoutMs() {
    const ret = wasm.feedIdleTimeoutMs();
    return ret >>> 0;
}

/**
 * Whether a picked image announces more pixels than may be decoded
 * (`MAX_IMAGE_PIXELS`); false for a format whose size is not read here.
 * @param {Uint8Array} bytes
 * @returns {boolean}
 */
export function imageTooLarge(bytes) {
    const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.imageTooLarge(ptr0, len0);
    return ret !== 0;
}

/**
 * Packs the frames of a voice memo: `frames` the encoder's chunks
 * concatenated, `lengths[i]` the byte length of chunk `i`. Rejects
 * `invalid` for a frame larger than the bitrate allows (the encoder was
 * not in constant-bitrate mode) or lengths that do not add up, `tooLarge`
 * past 15 minutes.
 * @param {VoiceBitrate} bitrate
 * @param {Uint8Array} frames
 * @param {Uint8Array} lengths
 * @returns {Uint8Array}
 */
export function packVoice(bitrate, frames, lengths) {
    const ptr0 = passArray8ToWasm0(frames, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray8ToWasm0(lengths, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.packVoice(bitrate, ptr0, len0, ptr1, len1);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v3;
}

/**
 * Protocol version spoken by this build.
 * @returns {number}
 */
export function protocolVersion() {
    const ret = wasm.protocolVersion();
    return ret >>> 0;
}

/**
 * What a scanned QR code holds (invitation or safety number); unknown
 * payload versions throw `unsupported`, anything else `invalid`.
 * @param {string} text
 * @returns {QrContent}
 */
export function qrDecode(text) {
    const ptr0 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.qrDecode(ptr0, len0);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Backoff before the reconnection number `attempt` (ms).
 * @param {number} attempt
 * @returns {number}
 */
export function reconnectDelay(attempt) {
    const ret = wasm.reconnectDelay(attempt);
    return ret >>> 0;
}

/**
 * Whether typed words form a valid recovery phrase (24 words of the list,
 * checksum), checked locally before `recoveryLogin`.
 * @param {string} words
 * @returns {boolean}
 */
export function recoveryWordsValid(words) {
    const ptr0 = passStringToWasm0(words, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.recoveryWordsValid(ptr0, len0);
    return ret !== 0;
}

/**
 * Returns the JPEG, PNG or WebP without EXIF (except its orientation),
 * XMP, IPTC, ICC profile, comments, text chunks or trailing data.
 * Rejects `unsupported` for any other format (re-encode it through a
 * canvas, or send it as a file after the notice) and `invalid` for a
 * broken image.
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 */
export function stripMetadata(bytes) {
    const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.stripMetadata(ptr0, len0);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v2;
}

/**
 * How long a `typingChanged` indicator stays shown without a new event.
 * @returns {number}
 */
export function typingShowMs() {
    const ret = wasm.typingShowMs();
    return ret >>> 0;
}

/**
 * The frames of a voice memo (a `ready` part whose render policy is
 * `voiceMemo`), for `AudioDecoder`.
 * @param {Uint8Array} bytes
 * @returns {VoiceFrames}
 */
export function voiceFrames(bytes) {
    const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.voiceFrames(ptr0, len0);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg_Error_30c8987f7c2ed4e2: function(arg0, arg1) {
            const ret = Error(getStringFromWasm0(arg0, arg1));
            return ret;
        },
        __wbg_Number_14af1003b8dd5ead: function(arg0) {
            const ret = Number(arg0);
            return ret;
        },
        __wbg___wbindgen_bigint_get_as_i64_a2383202b9353e4c: function(arg0, arg1) {
            const v = arg1;
            const ret = typeof(v) === 'bigint' ? v : undefined;
            getDataViewMemory0().setBigInt64(arg0 + 8 * 1, isLikeNone(ret) ? BigInt(0) : ret, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, !isLikeNone(ret), true);
        },
        __wbg___wbindgen_boolean_get_5b446f51afd21013: function(arg0) {
            const v = arg0;
            const ret = typeof(v) === 'boolean' ? v : undefined;
            return isLikeNone(ret) ? 0xFFFFFF : ret ? 1 : 0;
        },
        __wbg___wbindgen_debug_string_4687d8d8c2017d52: function(arg0, arg1) {
            const ret = debugString(arg1);
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_in_92f62ee1427d9e49: function(arg0, arg1) {
            const ret = arg0 in arg1;
            return ret;
        },
        __wbg___wbindgen_is_bigint_b123553bed3bb382: function(arg0) {
            const ret = typeof(arg0) === 'bigint';
            return ret;
        },
        __wbg___wbindgen_is_function_1f9d30630b8b1d3d: function(arg0) {
            const ret = typeof(arg0) === 'function';
            return ret;
        },
        __wbg___wbindgen_is_object_3c45d4f2dde4e749: function(arg0) {
            const val = arg0;
            const ret = typeof(val) === 'object' && val !== null;
            return ret;
        },
        __wbg___wbindgen_is_string_90b56bc79aad6f6c: function(arg0) {
            const ret = typeof(arg0) === 'string';
            return ret;
        },
        __wbg___wbindgen_is_undefined_8865fb403f8fe9d8: function(arg0) {
            const ret = arg0 === undefined;
            return ret;
        },
        __wbg___wbindgen_jsval_eq_02babf21faa37971: function(arg0, arg1) {
            const ret = arg0 === arg1;
            return ret;
        },
        __wbg___wbindgen_jsval_loose_eq_677f21e468d6b461: function(arg0, arg1) {
            const ret = arg0 == arg1;
            return ret;
        },
        __wbg___wbindgen_number_get_2e0e7dee9f701a71: function(arg0, arg1) {
            const obj = arg1;
            const ret = typeof(obj) === 'number' ? obj : undefined;
            getDataViewMemory0().setFloat64(arg0 + 8 * 1, isLikeNone(ret) ? 0 : ret, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, !isLikeNone(ret), true);
        },
        __wbg___wbindgen_string_get_0380ccaa2f57f0d9: function(arg0, arg1) {
            const obj = arg1;
            const ret = typeof(obj) === 'string' ? obj : undefined;
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg__wbg_cb_unref_dcc1a90847f04c41: function(arg0) {
            arg0._wbg_cb_unref();
        },
        __wbg_arrayBuffer_f07be74819944ea2: function() { return handleError(function (arg0) {
            const ret = arg0.arrayBuffer();
            return ret;
        }, arguments); },
        __wbg_call_1875a20c43a36133: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            const ret = arg0.call(arg1, arg2, arg3);
            return ret;
        }, arguments); },
        __wbg_call_187d372bd5fdd4aa: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = arg0.call(arg1, arg2);
            return ret;
        }, arguments); },
        __wbg_call_6137034ef55c9d0f: function() { return handleError(function (arg0, arg1) {
            const ret = arg0.call(arg1);
            return ret;
        }, arguments); },
        __wbg_close_d3ed56b5763be5ae: function() { return handleError(function (arg0) {
            arg0.close();
        }, arguments); },
        __wbg_crypto_38df2bab126b63dc: function(arg0) {
            const ret = arg0.crypto;
            return ret;
        },
        __wbg_data_522f7abc70721269: function(arg0) {
            const ret = arg0.data;
            return ret;
        },
        __wbg_done_b41a1d26cdb37fb6: function(arg0) {
            const ret = arg0.done;
            return ret;
        },
        __wbg_entries_fb6397112b1de25f: function(arg0) {
            const ret = Object.entries(arg0);
            return ret;
        },
        __wbg_from_296ca31f8d0f1c52: function(arg0) {
            const ret = Array.from(arg0);
            return ret;
        },
        __wbg_getRandomValues_436a51d0629d84e1: function() { return handleError(function (arg0, arg1) {
            globalThis.crypto.getRandomValues(getArrayU8FromWasm0(arg0, arg1));
        }, arguments); },
        __wbg_getRandomValues_a608c4436c19407a: function() { return handleError(function (arg0, arg1) {
            globalThis.crypto.getRandomValues(getArrayU8FromWasm0(arg0, arg1));
        }, arguments); },
        __wbg_getRandomValues_c44a50d8cfdaebeb: function() { return handleError(function (arg0, arg1) {
            arg0.getRandomValues(arg1);
        }, arguments); },
        __wbg_get_31af05bd4842a84f: function() { return handleError(function (arg0, arg1) {
            const ret = Reflect.get(arg0, arg1);
            return ret;
        }, arguments); },
        __wbg_get_658f6698067d9515: function() { return handleError(function (arg0, arg1) {
            const ret = Reflect.get(arg0, arg1);
            return ret;
        }, arguments); },
        __wbg_get_6c896e0571ddae51: function(arg0, arg1) {
            const ret = arg0[arg1 >>> 0];
            return ret;
        },
        __wbg_get_f75619e20cb68514: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            const ret = arg1.get(getStringFromWasm0(arg2, arg3));
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        }, arguments); },
        __wbg_get_unchecked_288889d017702237: function(arg0, arg1) {
            const ret = arg0[arg1 >>> 0];
            return ret;
        },
        __wbg_get_with_ref_key_6412cf3094599694: function(arg0, arg1) {
            const ret = arg0[arg1];
            return ret;
        },
        __wbg_headers_eba93595f8944c2f: function(arg0) {
            const ret = arg0.headers;
            return ret;
        },
        __wbg_instanceof_ArrayBuffer_a99f175873e5d9b8: function(arg0) {
            let result;
            try {
                result = arg0 instanceof ArrayBuffer;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_instanceof_Map_b2611749102d7ba3: function(arg0) {
            let result;
            try {
                result = arg0 instanceof Map;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_instanceof_Response_b8758567269c30b2: function(arg0) {
            let result;
            try {
                result = arg0 instanceof Response;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_instanceof_Uint8Array_828cef2aaacafc31: function(arg0) {
            let result;
            try {
                result = arg0 instanceof Uint8Array;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_isArray_e15a2ff68ffdbef2: function(arg0) {
            const ret = Array.isArray(arg0);
            return ret;
        },
        __wbg_isSafeInteger_717808ad6a54bd9e: function(arg0) {
            const ret = Number.isSafeInteger(arg0);
            return ret;
        },
        __wbg_iterator_e3c31c892080e444: function() {
            const ret = Symbol.iterator;
            return ret;
        },
        __wbg_length_7f3c00c40364105e: function(arg0) {
            const ret = arg0.length;
            return ret;
        },
        __wbg_length_d4bdea10311bd9cf: function(arg0) {
            const ret = arg0.length;
            return ret;
        },
        __wbg_msCrypto_bd5a034af96bcba6: function(arg0) {
            const ret = arg0.msCrypto;
            return ret;
        },
        __wbg_new_1dbf7428bba60a42: function(arg0) {
            const ret = new Uint8Array(arg0);
            return ret;
        },
        __wbg_new_28744009d011f847: function() {
            const ret = new Map();
            return ret;
        },
        __wbg_new_5502aad30c185fc8: function(arg0, arg1) {
            try {
                var state0 = {a: arg0, b: arg1};
                var cb0 = (arg0, arg1) => {
                    const a = state0.a;
                    state0.a = 0;
                    try {
                        return wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___js_sys_79242cbbb192643___Function_fn_wasm_bindgen_ace4bba24f04f00f___JsValue_____wasm_bindgen_ace4bba24f04f00f___sys__Undefined___js_sys_79242cbbb192643___Function_fn_wasm_bindgen_ace4bba24f04f00f___JsValue_____wasm_bindgen_ace4bba24f04f00f___sys__Undefined_______true_(a, state0.b, arg0, arg1);
                    } finally {
                        state0.a = a;
                    }
                };
                const ret = new Promise(cb0);
                return ret;
            } finally {
                state0.a = 0;
            }
        },
        __wbg_new_617a8cdb8bb1130e: function() {
            const ret = new Object();
            return ret;
        },
        __wbg_new_ee2291f50781bf1d: function() {
            const ret = new Array();
            return ret;
        },
        __wbg_new_from_slice_9a868026ffa4208a: function(arg0, arg1) {
            const ret = new Uint8Array(getArrayU8FromWasm0(arg0, arg1));
            return ret;
        },
        __wbg_new_typed_b01cb72a8af741a3: function(arg0, arg1) {
            try {
                var state0 = {a: arg0, b: arg1};
                var cb0 = (arg0, arg1) => {
                    const a = state0.a;
                    state0.a = 0;
                    try {
                        return wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___js_sys_79242cbbb192643___Function_fn_wasm_bindgen_ace4bba24f04f00f___JsValue_____wasm_bindgen_ace4bba24f04f00f___sys__Undefined___js_sys_79242cbbb192643___Function_fn_wasm_bindgen_ace4bba24f04f00f___JsValue_____wasm_bindgen_ace4bba24f04f00f___sys__Undefined_______true_(a, state0.b, arg0, arg1);
                    } finally {
                        state0.a = a;
                    }
                };
                const ret = new Promise(cb0);
                return ret;
            } finally {
                state0.a = 0;
            }
        },
        __wbg_new_with_length_3da0ad195f6f63ba: function(arg0) {
            const ret = new Uint8Array(arg0 >>> 0);
            return ret;
        },
        __wbg_new_with_str_d969ab40df6f3773: function() { return handleError(function (arg0, arg1, arg2, arg3) {
            const ret = new WebSocket(getStringFromWasm0(arg0, arg1), getStringFromWasm0(arg2, arg3));
            return ret;
        }, arguments); },
        __wbg_next_33784799010f1bbe: function(arg0) {
            const ret = arg0.next;
            return ret;
        },
        __wbg_next_f4aac29c42af995c: function() { return handleError(function (arg0) {
            const ret = arg0.next();
            return ret;
        }, arguments); },
        __wbg_node_84ea875411254db1: function(arg0) {
            const ret = arg0.node;
            return ret;
        },
        __wbg_now_aa4ccb83129e9e55: function() {
            const ret = Date.now();
            return ret;
        },
        __wbg_ok_125878a7db256ecb: function(arg0) {
            const ret = arg0.ok;
            return ret;
        },
        __wbg_process_44c7a14e11e9f69e: function(arg0) {
            const ret = arg0.process;
            return ret;
        },
        __wbg_protocol_f3c53ad42fd438f8: function(arg0, arg1) {
            const ret = arg1.protocol;
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_prototypesetcall_bc27214492979395: function(arg0, arg1, arg2) {
            Uint8Array.prototype.set.call(getArrayU8FromWasm0(arg0, arg1), arg2);
        },
        __wbg_push_2baf45db356cf468: function(arg0, arg1) {
            const ret = arg0.push(arg1);
            return ret;
        },
        __wbg_queueMicrotask_9833f9a49df95a49: function(arg0) {
            const ret = arg0.queueMicrotask;
            return ret;
        },
        __wbg_queueMicrotask_a72f977e97f23c5f: function(arg0) {
            queueMicrotask(arg0);
        },
        __wbg_randomFillSync_6c25eac9869eb53c: function() { return handleError(function (arg0, arg1) {
            arg0.randomFillSync(arg1);
        }, arguments); },
        __wbg_readyState_d8514376867e415b: function(arg0) {
            const ret = arg0.readyState;
            return ret;
        },
        __wbg_require_b4edbdcf3e2a1ef0: function() { return handleError(function () {
            const ret = module.require;
            return ret;
        }, arguments); },
        __wbg_resolve_0076e10020304ede: function(arg0) {
            const ret = Promise.resolve(arg0);
            return ret;
        },
        __wbg_send_c1dad0ec2e52defb: function() { return handleError(function (arg0, arg1, arg2) {
            arg0.send(getArrayU8FromWasm0(arg1, arg2));
        }, arguments); },
        __wbg_set_6ae97e73113c4f0b: function(arg0, arg1, arg2) {
            const ret = arg0.set(arg1, arg2);
            return ret;
        },
        __wbg_set_6be42768c690e380: function(arg0, arg1, arg2) {
            arg0[arg1] = arg2;
        },
        __wbg_set_bea140a88be9b277: function(arg0, arg1, arg2) {
            arg0[arg1 >>> 0] = arg2;
        },
        __wbg_set_binaryType_21835bf0df8f70aa: function(arg0, arg1) {
            arg0.binaryType = __wbindgen_enum_BinaryType[arg1];
        },
        __wbg_set_onclose_a84370531f3d2948: function(arg0, arg1) {
            arg0.onclose = arg1;
        },
        __wbg_set_onerror_94ee307653399172: function(arg0, arg1) {
            arg0.onerror = arg1;
        },
        __wbg_set_onmessage_cb6f77d2d8e0402a: function(arg0, arg1) {
            arg0.onmessage = arg1;
        },
        __wbg_set_onopen_c914147e8a2db4b0: function(arg0, arg1) {
            arg0.onopen = arg1;
        },
        __wbg_static_accessor_GLOBAL_266715b9d96ba635: function() {
            const ret = typeof global === 'undefined' ? null : global;
            return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
        },
        __wbg_static_accessor_GLOBAL_THIS_10fb7dc1ae063179: function() {
            const ret = typeof globalThis === 'undefined' ? null : globalThis;
            return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
        },
        __wbg_static_accessor_SELF_0b583911f537483a: function() {
            const ret = typeof self === 'undefined' ? null : self;
            return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
        },
        __wbg_static_accessor_WINDOW_d7f903d1508cbdc4: function() {
            const ret = typeof window === 'undefined' ? null : window;
            return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
        },
        __wbg_subarray_002b94d5e13d1411: function(arg0, arg1, arg2) {
            const ret = arg0.subarray(arg1 >>> 0, arg2 >>> 0);
            return ret;
        },
        __wbg_then_c949d5a25a4e78f8: function(arg0, arg1, arg2) {
            const ret = arg0.then(arg1, arg2);
            return ret;
        },
        __wbg_then_e71170d78fcf8954: function(arg0, arg1) {
            const ret = arg0.then(arg1);
            return ret;
        },
        __wbg_value_f3c585ee8f5ba40c: function(arg0) {
            const ret = arg0.value;
            return ret;
        },
        __wbg_versions_276b2795b1c6a219: function(arg0) {
            const ret = arg0.versions;
            return ret;
        },
        __wbindgen_generic_0000000000000001: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref], shim_idx: 1624, ret: Result(Unit), inner_ret: Some(Result(Unit)) }, mutable: true }) -> Externref`.
            const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___wasm_bindgen_ace4bba24f04f00f___JsValue__core_37ee0ce0c4cd57d5___result__Result_____wasm_bindgen_ace4bba24f04f00f___JsError___true_);
            return ret;
        },
        __wbindgen_generic_0000000000000002: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref], shim_idx: 8, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
            const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___wasm_bindgen_ace4bba24f04f00f___JsValue______true_);
            return ret;
        },
        __wbindgen_generic_0000000000000003: function(arg0, arg1) {
            // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("MessageEvent")], shim_idx: 8, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
            const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___wasm_bindgen_ace4bba24f04f00f___JsValue______true__292);
            return ret;
        },
        __wbindgen_generic_0000000000000004: function(arg0) {
            // Cast intrinsic for `F64 -> Externref`.
            const ret = arg0;
            return ret;
        },
        __wbindgen_generic_0000000000000005: function(arg0) {
            // Cast intrinsic for `I64 -> Externref`.
            const ret = arg0;
            return ret;
        },
        __wbindgen_generic_0000000000000006: function(arg0, arg1) {
            // Cast intrinsic for `Ref(Slice(U8)) -> NamedExternref("Uint8Array")`.
            const ret = getArrayU8FromWasm0(arg0, arg1);
            return ret;
        },
        __wbindgen_generic_0000000000000007: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return ret;
        },
        __wbindgen_generic_0000000000000008: function(arg0) {
            // Cast intrinsic for `U64 -> Externref`.
            const ret = BigInt.asUintN(64, arg0);
            return ret;
        },
        __wbindgen_generic_0000000000000009: function(arg0, arg1) {
            var v0 = getArrayU8FromWasm0(arg0, arg1).slice();
            wasm.__wbindgen_free(arg0, arg1 * 1, 1);
            // Cast intrinsic for `Vector(U8) -> Externref`.
            const ret = v0;
            return ret;
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            const offset = table.grow(4);
            table.set(0, undefined);
            table.set(offset + 0, undefined);
            table.set(offset + 1, null);
            table.set(offset + 2, true);
            table.set(offset + 3, false);
        },
    };
    return {
        __proto__: null,
        "./qxp_core_wasm_bg.js": import0,
    };
}

function wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___wasm_bindgen_ace4bba24f04f00f___JsValue______true_(arg0, arg1, arg2) {
    wasm.wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___wasm_bindgen_ace4bba24f04f00f___JsValue______true_(arg0, arg1, arg2);
}

function wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___wasm_bindgen_ace4bba24f04f00f___JsValue______true__292(arg0, arg1, arg2) {
    wasm.wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___wasm_bindgen_ace4bba24f04f00f___JsValue______true__292(arg0, arg1, arg2);
}

function wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___wasm_bindgen_ace4bba24f04f00f___JsValue__core_37ee0ce0c4cd57d5___result__Result_____wasm_bindgen_ace4bba24f04f00f___JsError___true_(arg0, arg1, arg2) {
    const ret = wasm.wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___wasm_bindgen_ace4bba24f04f00f___JsValue__core_37ee0ce0c4cd57d5___result__Result_____wasm_bindgen_ace4bba24f04f00f___JsError___true_(arg0, arg1, arg2);
    if (ret[1]) {
        throw takeFromExternrefTable0(ret[0]);
    }
}

function wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___js_sys_79242cbbb192643___Function_fn_wasm_bindgen_ace4bba24f04f00f___JsValue_____wasm_bindgen_ace4bba24f04f00f___sys__Undefined___js_sys_79242cbbb192643___Function_fn_wasm_bindgen_ace4bba24f04f00f___JsValue_____wasm_bindgen_ace4bba24f04f00f___sys__Undefined_______true_(arg0, arg1, arg2, arg3) {
    wasm.wasm_bindgen_ace4bba24f04f00f___convert__closures_____invoke___js_sys_79242cbbb192643___Function_fn_wasm_bindgen_ace4bba24f04f00f___JsValue_____wasm_bindgen_ace4bba24f04f00f___sys__Undefined___js_sys_79242cbbb192643___Function_fn_wasm_bindgen_ace4bba24f04f00f___JsValue_____wasm_bindgen_ace4bba24f04f00f___sys__Undefined_______true_(arg0, arg1, arg2, arg3);
}


const __wbindgen_enum_BinaryType = ["blob", "arraybuffer"];
const CallFramesFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_callframes_free(ptr, 1));
const QxpClientFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_qxpclient_free(ptr, 1));

function addToExternrefTable0(obj) {
    const idx = wasm.__externref_table_alloc();
    wasm.__wbindgen_externrefs.set(idx, obj);
    return idx;
}

const CLOSURE_DTORS = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(state => wasm.__wbindgen_destroy_closure(state.a, state.b));

function debugString(val) {
    // primitive types
    const type = typeof val;
    if (type == 'number' || type == 'boolean' || val == null) {
        return  `${val}`;
    }
    if (type == 'string') {
        return `"${val}"`;
    }
    if (type == 'symbol') {
        const description = val.description;
        if (description == null) {
            return 'Symbol';
        } else {
            return `Symbol(${description})`;
        }
    }
    if (type == 'function') {
        const name = val.name;
        if (typeof name == 'string' && name.length > 0) {
            return `Function(${name})`;
        } else {
            return 'Function';
        }
    }
    // objects
    if (Array.isArray(val)) {
        const length = val.length;
        let debug = '[';
        if (length > 0) {
            debug += debugString(val[0]);
        }
        for(let i = 1; i < length; i++) {
            debug += ', ' + debugString(val[i]);
        }
        debug += ']';
        return debug;
    }
    // Test for built-in
    const builtInMatches = /\[object ([^\]]+)\]/.exec(toString.call(val));
    let className;
    if (builtInMatches && builtInMatches.length > 1) {
        className = builtInMatches[1];
    } else {
        // Failed to match the standard '[object ClassName]'
        return toString.call(val);
    }
    if (className == 'Object') {
        // we're a user defined class or Object
        // JSON.stringify avoids problems with cycles, and is generally much
        // easier than looping through ownProperties of `val`.
        try {
            return 'Object(' + JSON.stringify(val) + ')';
        } catch (_) {
            return 'Object';
        }
    }
    // errors
    if (val instanceof Error) {
        return `${val.name}: ${val.message}\n${val.stack}`;
    }
    // TODO we could test for more things here, like `Set`s and `Map`s.
    return className;
}

function getArrayJsValueFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    const mem = getDataViewMemory0();
    const result = [];
    for (let i = ptr; i < ptr + 4 * len; i += 4) {
        result.push(wasm.__wbindgen_externrefs.get(mem.getUint32(i, true)));
    }
    wasm.__externref_drop_slice(ptr, len);
    return result;
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

function getStringFromWasm0(ptr, len) {
    return decodeText(ptr >>> 0, len);
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function handleError(f, args) {
    try {
        return f.apply(this, args);
    } catch (e) {
        const idx = addToExternrefTable0(e);
        wasm.__wbindgen_exn_store(idx);
    }
}

function isLikeNone(x) {
    return x === undefined || x === null;
}

function makeMutClosure(arg0, arg1, f) {
    const state = { a: arg0, b: arg1, cnt: 1 };
    const real = (...args) => {

        // First up with a closure we increment the internal reference
        // count. This ensures that the Rust closure environment won't
        // be deallocated while we're invoking it.
        state.cnt++;
        const a = state.a;
        state.a = 0;
        try {
            return f(a, state.b, ...args);
        } finally {
            state.a = a;
            real._wbg_cb_unref();
        }
    };
    real._wbg_cb_unref = () => {
        if (--state.cnt === 0) {
            wasm.__wbindgen_destroy_closure(state.a, state.b);
            state.a = 0;
            CLOSURE_DTORS.unregister(state);
        }
    };
    CLOSURE_DTORS.register(real, state, state);
    return real;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayJsValueToWasm0(array, malloc) {
    const ptr = malloc(array.length * 4, 4) >>> 0;
    for (let i = 0; i < array.length; i++) {
        const add = addToExternrefTable0(array[i]);
        getDataViewMemory0().setUint32(ptr + 4 * i, add, true);
    }
    WASM_VECTOR_LEN = array.length;
    return ptr;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
    numBytesDecoded += len;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
        cachedTextDecoder.decode();
        numBytesDecoded = len;
    }
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('qxp_core_wasm_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
