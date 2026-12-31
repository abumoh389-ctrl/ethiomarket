
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  LayoutDashboard, Users, ShoppingBag, BriefcaseBusiness,
  HardHat, Wrench, Tags, Flag, ClipboardList, Search,
  RefreshCw, Pencil, Trash2, CheckCircle, XCircle, Ban,
  ShieldCheck, Plus, X, Menu, LogOut, MessageCircle, Send,
  Camera, ImageOff
} from "lucide-react";

import { supabase } from "../services/supabase";
import "./Admin.css";

const OFFICIAL_ADMIN_NAME = "EthioMarket Administration";

const SECTIONS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "users", label: "Users", icon: Users },
  { id: "products", label: "Products", icon: ShoppingBag },
  { id: "jobs", label: "Jobs", icon: BriefcaseBusiness },
  { id: "workers", label: "Workers", icon: HardHat },
  { id: "services", label: "Services", icon: Wrench },
  { id: "categories", label: "Categories", icon: Tags },
  { id: "reports", label: "Reports", icon: Flag },
  { id: "photoReports", label: "Photo Reports", icon: Camera },
  { id: "logs", label: "Activity logs", icon: ClipboardList },
];

const TABLES = {
  products: {
    table: "products",
    title: "Products",
    fields: [
      ["title", "Title", "text"],
      ["description", "Description", "textarea"],
      ["price_etb", "Price (ETB)", "number"],
      ["region", "Region", "text"],
      ["zone", "Zone", "text"],
      ["city", "City", "text"],
      ["area", "Area", "text"],
      ["availability", "Availability", "select", ["active", "paused", "sold"]],
      ["moderation_status", "Moderation", "select", ["pending", "approved", "rejected", "removed"]],
      ["rejection_reason", "Rejection reason", "text"],
    ],
    columns: ["title", "price_etb", "city", "availability", "moderation_status", "created_at"],
  },
  jobs: {
    table: "jobs",
    title: "Jobs",
    fields: [
      ["title", "Title", "text"],
      ["description", "Description", "textarea"],
      ["budget_etb", "Budget (ETB)", "number"],
      ["region", "Region", "text"],
      ["zone", "Zone", "text"],
      ["city", "City", "text"],
      ["area", "Area", "text"],
      ["job_status", "Job status", "select", ["open", "worker_selected", "in_progress", "completed", "cancelled", "closed"]],
      ["moderation_status", "Moderation", "select", ["pending", "approved", "rejected", "removed"]],
      ["rejection_reason", "Rejection reason", "text"],
    ],
    columns: ["title", "budget_etb", "city", "job_status", "moderation_status", "created_at"],
  },
  workers: {
    table: "worker_profiles",
    title: "Worker profiles",
    fields: [
      ["display_name", "Display name", "text"],
      ["description", "Description", "textarea"],
      ["experience_years", "Experience (years)", "number"],
      ["region", "Region", "text"],
      ["zone", "Zone", "text"],
      ["city", "City", "text"],
      ["area", "Area", "text"],
      ["moderation_status", "Moderation", "select", ["pending", "approved", "rejected", "removed"]],
      ["rejection_reason", "Rejection reason", "text"],
    ],
    columns: ["display_name", "city", "experience_years", "moderation_status", "created_at"],
  },
  services: {
    table: "worker_services",
    title: "Services",
    fields: [
      ["title", "Title", "text"],
      ["description", "Description", "textarea"],
      ["price_amount", "Price", "number"],
      ["price_max", "Maximum price", "number"],
      ["region", "Region", "text"],
      ["zone", "Zone", "text"],
      ["city", "City", "text"],
      ["area", "Area", "text"],
      ["is_paused", "Paused", "boolean"],
      ["moderation_status", "Moderation", "select", ["pending", "approved", "rejected", "removed"]],
      ["rejection_reason", "Rejection reason", "text"],
    ],
    columns: ["title", "price_amount", "city", "is_paused", "moderation_status", "created_at"],
  },
};

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString() : "—";

const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString() : "—";

const readable = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
};

// ─── Photo Reports Section ────────────────────────────────────────────────────

function PhotoReportsSection({
  reports,
  pending,
  currentUser,
  saving,
  setSaving,
  setError,
  notify,
  writeLog,
  setPhotoReports,
}) {
  if (pending) {
    return (
      <div className="admin-empty admin-report-message">
        <ImageOff size={32} />
        <strong>Photo reports require the photo posts database migration</strong>
        <p>Migration 010_photo_moderation.sql must be applied first.</p>
      </div>
    );
  }

  async function removePost(photoPostId) {
    if (!window.confirm(`Remove photo post ${photoPostId}? This cannot be undone.`)) return;

    setSaving(true);

    try {
      const { error: removeError } = await supabase
        .from("photo_posts")
        .update({ moderation_status: "removed" })
        .eq("id", photoPostId);

      if (removeError) throw removeError;

      const { error: logError } = await supabase
        .from("admin_logs")
        .insert({
          admin_id: currentUser.id,
          action: "remove_photo_post",
          target_type: "photo_post",
          target_id: String(photoPostId),
        });

      if (logError) console.error("Admin log error:", logError.message);

      setPhotoReports((current) =>
        current.filter((report) => report.photo_post_id !== photoPostId)
      );

      await writeLog("remove_photo_post", "photo_post", photoPostId);

      notify("Photo post removed.");
    } catch (err) {
      setError(err.message || "Could not remove the photo post.");
    } finally {
      setSaving(false);
    }
  }

  if (reports.length === 0) {
    return (
      <div className="admin-empty">
        <Camera size={32} />
        <strong>No photo reports</strong>
        <p>No photo posts have been reported yet.</p>
      </div>
    );
  }

  return (
    <div className="admin-table-wrap">
      <table>
        <thead>
          <tr>
            <th>Reporter</th>
            <th>Reason</th>
            <th>Photo Post</th>
            <th>Reported</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {reports.map((report) => (
            <tr key={report.id}>
              <td>{report.profiles?.full_name || report.reporter_id || "—"}</td>
              <td>{report.reason || "—"}</td>
              <td>
                <a
                  href={`/photoscroll/${report.photo_post_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="admin-link"
                >
                  {String(report.photo_post_id).slice(0, 8)}…
                </a>
              </td>
              <td>{formatDate(report.created_at)}</td>
              <td>
                <button
                  className="admin-icon-button danger"
                  title="Remove post"
                  disabled={saving}
                  onClick={() => removePost(report.photo_post_id)}
                  aria-label={`Remove photo post ${report.photo_post_id}`}
                >
                  <Trash2 size={16} />
                  Remove Post
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Admin() {
  const [activeSection, setActiveSection] = useState("overview");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");

  const [currentUser, setCurrentUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [data, setData] = useState({
    profiles: [],
    roles: [],
    products: [],
    jobs: [],
    workers: [],
    services: [],
    categories: [],
    logs: [],
  });

  const [editing, setEditing] = useState(null);
  const [editValues, setEditValues] = useState({});
  const [categoryForm, setCategoryForm] = useState(null);

  // PHOTO REPORTS (migration-gated moderation queue)
  const [photoReports, setPhotoReports] = useState([]);
  const [photoReportsPending, setPhotoReportsPending] = useState(false);

  // OFFICIAL ADMIN CHAT
  const [chatMember, setChatMember] = useState(null);
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);

  // LOAD ADMIN DATA
  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const user = authData?.user;

      if (!user) {
        throw new Error("Please sign in before opening the admin dashboard.");
      }

      setCurrentUser(user);

      const { data: adminResult, error: adminError } =
        await supabase.rpc("is_admin");

      if (adminError) throw adminError;

      if (adminResult !== true) {
        setIsAdmin(false);
        throw new Error("Access denied. This account is not an administrator.");
      }

      setIsAdmin(true);

      const requests = await Promise.all([
        supabase.from("profiles").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("user_roles").select("user_id, role"),
        supabase.from("products").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("jobs").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("worker_profiles").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("worker_services").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("categories").select("*").order("sort_order", { ascending: true }).limit(500),
        supabase.from("admin_logs").select("*").order("created_at", { ascending: false }).limit(100),
      ]);

      const labels = [
        "profiles", "user_roles", "products", "jobs",
        "worker_profiles", "worker_services", "categories", "admin_logs"
      ];

      const failed = requests.find((result) => result.error);

      if (failed) throw new Error(failed.error.message);

      const resultData = {};

      requests.forEach((result, index) => {
        resultData[labels[index]] = result.data || [];
      });

      setData({
        profiles: resultData.profiles,
        roles: resultData.user_roles,
        products: resultData.products,
        jobs: resultData.jobs,
        workers: resultData.worker_profiles,
        services: resultData.worker_services,
        categories: resultData.categories,
        logs: resultData.admin_logs,
      });
    } catch (err) {
      setError(err.message || "Unable to load the admin dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // LOAD PHOTO REPORTS when that section is activated
  useEffect(() => {
    if (activeSection !== "photoReports") return;

    let active = true;

    async function loadPhotoReports() {
      setPhotoReportsPending(false);

      const { data: reportRows, error: reportError } = await supabase
        .from("reports")
        .select("*, profiles!reporter_id(full_name)")
        .not("photo_post_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(50);

      if (!active) return;

      if (reportError) {
        if (reportError.code === "42P01" || reportError.code === "PGRST200") {
          setPhotoReportsPending(true);
        } else {
          setError(reportError.message || "Failed to load photo reports.");
        }
      } else {
        setPhotoReports(reportRows || []);
      }
    }

    loadPhotoReports();

    return () => {
      active = false;
    };
  }, [activeSection]);

  // ADMIN ACTIVITY LOG
  const writeLog = async (action, targetType, targetId, details = {}) => {
    if (!currentUser?.id) return;

    const { error: logError } = await supabase
      .from("admin_logs")
      .insert({
        admin_id: currentUser.id,
        action,
        target_type: targetType,
        target_id: String(targetId),
        details,
      });

    if (logError) console.error("Admin log error:", logError.message);
  };

  const notify = (message) => {
    setNotice(message);
    setError("");
  };

  // LOAD CHAT MESSAGES
  const loadMessages = useCallback(async (id) => {
    if (!id) return;

    const { data: messageData, error: messageError } = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", id)
      .order("created_at", { ascending: true });

    if (messageError) {
      setError(`Could not load messages: ${messageError.message}`);
      return;
    }

    setMessages(messageData || []);
  }, []);

  // OPEN OR CREATE ADMIN CONVERSATION
  const openChat = async (member) => {
    if (!currentUser?.id || !member?.id) return;

    setChatMember(member);
    setConversationId(null);
    setMessages([]);
    setMessageText("");
    setChatLoading(true);
    setError("");

    try {
      const { data: existing, error: findError } = await supabase
        .from("conversations")
        .select("id")
        .or(
          `and(user_one.eq.${currentUser.id},user_two.eq.${member.id}),and(user_one.eq.${member.id},user_two.eq.${currentUser.id})`
        )
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (findError) throw findError;

      let activeConversation = existing;

      if (!activeConversation) {
        const { data: created, error: createError } = await supabase
          .from("conversations")
          .insert({
            user_one: currentUser.id,
            user_two: member.id,
          })
          .select("id")
          .single();

        if (createError) throw createError;

        activeConversation = created;
      }

      setConversationId(activeConversation.id);
      await loadMessages(activeConversation.id);
    } catch (err) {
      setError(err.message || "Could not open this conversation.");
    } finally {
      setChatLoading(false);
    }
  };

  // REALTIME MESSAGE LISTENER
  useEffect(() => {
    if (!conversationId) return;

    const channel = supabase
      .channel(`admin-chat-${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => loadMessages(conversationId)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, loadMessages]);

  // SEND OFFICIAL ADMIN MESSAGE
  const sendMessage = async (event) => {
    event.preventDefault();

    const body = messageText.trim();

    if (!body || !conversationId || !currentUser?.id) return;

    setSendingMessage(true);
    setError("");

    try {
      const { error: insertError } = await supabase
        .from("messages")
        .insert({
          conversation_id: conversationId,
          sender_id: currentUser.id,
          body,
        });

      if (insertError) throw insertError;

      setMessageText("");
      await loadMessages(conversationId);
    } catch (err) {
      setError(err.message || "Message could not be sent.");
    } finally {
      setSendingMessage(false);
    }
  };

  const closeChat = () => {
    setChatMember(null);
    setConversationId(null);
    setMessages([]);
    setMessageText("");
  };

  // GET SECTION RECORDS
  const getSectionRecords = () => {
    switch (activeSection) {
      case "users": return data.profiles;
      case "products": return data.products;
      case "jobs": return data.jobs;
      case "workers": return data.workers;
      case "services": return data.services;
      case "categories": return data.categories;
      case "logs": return data.logs;
      default: return [];
    }
  };

  const filteredRecords = useMemo(() => {
    const records = getSectionRecords();
    const term = search.trim().toLowerCase();

    if (!term) return records;

    return records.filter((record) =>
      Object.values(record).some((value) =>
        readable(value).toLowerCase().includes(term)
      )
    );
  }, [activeSection, search, data]);

  // EDIT RECORD
  const openEdit = (section, record) => {
    setEditing({ section, record });

    const values = {};

    TABLES[section]?.fields.forEach(([key]) => {
      values[key] = record[key] ?? "";
    });

    setEditValues(values);
  };

  const saveEdit = async () => {
    if (!editing) return;

    const config = TABLES[editing.section];

    if (!config) return;

    setSaving(true);
    setError("");

    try {
      const values = { ...editValues };

      config.fields.forEach(([key, , type]) => {
        if (type === "number") {
          values[key] = values[key] === "" ? null : Number(values[key]);
        }
      });

      if (values.moderation_status) {
        values.moderated_by = currentUser.id;
        values.moderated_at = new Date().toISOString();
      }

      const { error: updateError } = await supabase
        .from(config.table)
        .update(values)
        .eq("id", editing.record.id);

      if (updateError) throw updateError;

      await writeLog("updated", editing.section, editing.record.id, values);
      setEditing(null);
      await loadData();
      notify("Record updated successfully.");
    } catch (err) {
      setError(err.message || "Could not update this record.");
    } finally {
      setSaving(false);
    }
  };

  // MODERATE RECORD
  const moderateRecord = async (section, record, status) => {
    const config = TABLES[section];

    if (!config) return;

    let reason = "";

    if (status === "rejected") {
      reason = window.prompt("Enter the reason for rejecting this post:") || "";

      if (!reason.trim()) {
        setError("A rejection reason is required.");
        return;
      }
    }

    if (!window.confirm(
      `Are you sure you want to mark this ${config.title.toLowerCase()} record as ${status}?`
    )) return;

    setSaving(true);
    setError("");

    try {
      const update = {
        moderation_status: status,
        moderated_by: currentUser.id,
        moderated_at: new Date().toISOString(),
        rejection_reason: status === "rejected" ? reason : null,
      };

      const { error: updateError } = await supabase
        .from(config.table)
        .update(update)
        .eq("id", record.id);

      if (updateError) throw updateError;

      await writeLog(status, section, record.id, update);
      await loadData();
      notify(`Record ${status} successfully.`);
    } catch (err) {
      setError(err.message || "Moderation action failed.");
    } finally {
      setSaving(false);
    }
  };

  // DELETE RECORD
  const deleteRecord = async (section, record) => {
    const config = TABLES[section];

    if (!config) return;

    const name = record.title || record.display_name || record.full_name || "this record";

    if (!window.confirm(`Permanently delete "${name}"? This cannot be undone.`)) return;

    setSaving(true);
    setError("");

    try {
      const { error: deleteError } = await supabase
        .from(config.table)
        .delete()
        .eq("id", record.id);

      if (deleteError) throw deleteError;

      await writeLog("deleted", section, record.id, { name });
      await loadData();
      notify("Record deleted successfully.");
    } catch (err) {
      setError(err.message || "Could not delete this record.");
    } finally {
      setSaving(false);
    }
  };

  // SUSPEND / REACTIVATE USER
  const toggleBan = async (profile) => {
    if (!profile?.id) return;

    if (profile.id === currentUser?.id) {
      setError("You cannot suspend your own administrator account.");
      return;
    }

    const isSuspended = profile.is_banned === true;

    if (isSuspended) {
      if (!window.confirm(`Reactivate ${profile.full_name || "this member"}?`)) return;

      setSaving(true);
      setError("");

      try {
        const { error: rpcError } = await supabase.rpc("reactivate_member", {
          target_user_id: profile.id,
        });

        if (rpcError) throw rpcError;

        await writeLog("user_reactivated", "user", profile.id, {
          member_name: profile.full_name,
        });

        await loadData();
        notify(`${profile.full_name || "Member"} has been reactivated.`);
      } catch (err) {
        setError(err.message || "Could not reactivate this member.");
      } finally {
        setSaving(false);
      }

      return;
    }

    const reason = window.prompt(
      `Enter the reason for suspending ${profile.full_name || "this member"}:`
    );

    if (reason === null) return;

    if (!reason.trim()) {
      setError("A suspension reason is required.");
      return;
    }

    const durationInput = window.prompt(
      "Enter suspension duration in days:\n\n7 = 7 days\n14 = 14 days\n30 = 30 days\n0 = Permanent suspension",
      "7"
    );

    if (durationInput === null) return;

    const durationDays = Number(durationInput);

    if (!Number.isInteger(durationDays) || durationDays < 0) {
      setError("Enter a valid whole number of days.");
      return;
    }

    const durationText = durationDays === 0 ? "Permanent" : `${durationDays} days`;

    if (!window.confirm(
      `Suspend ${profile.full_name || "this member"}?\nReason: ${reason.trim()}\nDuration: ${durationText}`
    )) return;

    setSaving(true);
    setError("");

    try {
      const { error: rpcError } = await supabase.rpc("suspend_member", {
        target_user_id: profile.id,
        reason: reason.trim(),
        duration_days: durationDays,
      });

      if (rpcError) throw rpcError;

      await writeLog("user_suspended", "user", profile.id, {
        member_name: profile.full_name,
        reason: reason.trim(),
        duration_days: durationDays,
      });

      await loadData();
      notify(`${profile.full_name || "Member"} has been suspended.`);
    } catch (err) {
      setError(err.message || "Could not suspend this member.");
    } finally {
      setSaving(false);
    }
  };

  // VERIFY USER
  const toggleVerification = async (profile) => {
    const nextValue = !profile.is_verified;

    if (!window.confirm(
      `${nextValue ? "Verify" : "Remove verification from"} ${profile.full_name || "this user"}?`
    )) return;

    setSaving(true);
    setError("");

    try {
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ is_verified: nextValue })
        .eq("id", profile.id);

      if (updateError) throw updateError;

      await writeLog(
        nextValue ? "user_verified" : "user_unverified",
        "user",
        profile.id
      );

      await loadData();
      notify(nextValue ? "User verified." : "Verification removed.");
    } catch (err) {
      setError(err.message || "Could not update verification.");
    } finally {
      setSaving(false);
    }
  };

  // CATEGORY MANAGEMENT
  const saveCategory = async () => {
    if (!categoryForm?.name_en?.trim()) {
      setError("Enter the English category name.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        name_en: categoryForm.name_en.trim(),
        name_am: categoryForm.name_am?.trim() || null,
        slug: categoryForm.slug?.trim() ||
          categoryForm.name_en.trim().toLowerCase().replace(/\s+/g, "-"),
        type: categoryForm.type || "product",
        is_active: categoryForm.is_active ?? true,
        sort_order: Number(categoryForm.sort_order || 0),
      };

      let result;

      if (categoryForm.id) {
        result = await supabase
          .from("categories")
          .update(payload)
          .eq("id", categoryForm.id);
      } else {
        result = await supabase.from("categories").insert(payload);
      }

      if (result.error) throw result.error;

      await writeLog(
        categoryForm.id ? "category_updated" : "category_created",
        "category",
        categoryForm.id || payload.slug,
        payload
      );

      setCategoryForm(null);
      await loadData();
      notify("Category saved.");
    } catch (err) {
      setError(err.message || "Could not save category.");
    } finally {
      setSaving(false);
    }
  };

  const deleteCategory = async (category) => {
    if (!window.confirm(`Delete category "${category.name_en}"?`)) return;

    setSaving(true);
    setError("");

    try {
      const { error: deleteError } = await supabase
        .from("categories")
        .delete()
        .eq("id", category.id);

      if (deleteError) throw deleteError;

      await writeLog("category_deleted", "category", category.id);
      await loadData();
      notify("Category deleted.");
    } catch (err) {
      setError(err.message || "Could not delete this category.");
    } finally {
      setSaving(false);
    }
  };

  // STATISTICS
  const stats = [
    { label: "Total users", value: data.profiles.length, icon: Users },
    { label: "Products", value: data.products.length, icon: ShoppingBag },
    { label: "Jobs", value: data.jobs.length, icon: BriefcaseBusiness },
    { label: "Workers", value: data.workers.length, icon: HardHat },
    { label: "Services", value: data.services.length, icon: Wrench },
    { label: "Suspended users", value: data.profiles.filter((p) => p.is_banned).length, icon: Ban },
    {
      label: "Pending moderation",
      value: [...data.products, ...data.jobs, ...data.workers, ...data.services]
        .filter((item) => item.moderation_status === "pending").length,
      icon: Flag,
    },
  ];

  // ACTION BUTTONS
  const renderActions = (section, record) => (
    <div className="admin-actions">
      {TABLES[section] && (
        <button
          className="admin-icon-button"
          title="Edit"
          onClick={() => openEdit(section, record)}
          disabled={saving}
        >
          <Pencil size={16} />
        </button>
      )}

      {TABLES[section] && record.moderation_status === "pending" && (
        <>
          <button
            className="admin-icon-button success"
            title="Approve"
            onClick={() => moderateRecord(section, record, "approved")}
            disabled={saving}
          >
            <CheckCircle size={16} />
          </button>

          <button
            className="admin-icon-button danger"
            title="Reject"
            onClick={() => moderateRecord(section, record, "rejected")}
            disabled={saving}
          >
            <XCircle size={16} />
          </button>
        </>
      )}

      {section === "users" && (
        <>
          <button
            className="admin-icon-button"
            title="Message member officially"
            onClick={() => openChat(record)}
            disabled={saving || record.id === currentUser?.id}
          >
            <MessageCircle size={16} />
          </button>

          <button
            className="admin-icon-button success"
            title="Verify user"
            onClick={() => toggleVerification(record)}
            disabled={saving}
          >
            <ShieldCheck size={16} />
          </button>

          <button
            className="admin-icon-button danger"
            title={record.is_banned ? "Reactivate user" : "Suspend user"}
            onClick={() => toggleBan(record)}
            disabled={saving || record.id === currentUser?.id}
          >
            {record.is_banned ? <CheckCircle size={16} /> : <Ban size={16} />}
          </button>
        </>
      )}

      {TABLES[section] && (
        <button
          className="admin-icon-button danger"
          title="Delete"
          onClick={() => deleteRecord(section, record)}
          disabled={saving}
        >
          <Trash2 size={16} />
        </button>
      )}

      {section === "categories" && (
        <>
          <button
            className="admin-icon-button"
            title="Edit category"
            onClick={() => setCategoryForm({ ...record })}
          >
            <Pencil size={16} />
          </button>

          <button
            className="admin-icon-button danger"
            title="Delete category"
            onClick={() => deleteCategory(record)}
            disabled={saving}
          >
            <Trash2 size={16} />
          </button>
        </>
      )}
    </div>
  );

  // TABLE RENDERING
  const renderTable = () => {
    const records = filteredRecords;

    if (activeSection === "logs") {
      return (
        <div className="admin-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Action</th>
                <th>Target</th>
                <th>Target ID</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id}>
                  <td>{record.action}</td>
                  <td>{record.target_type}</td>
                  <td className="admin-id">{record.target_id}</td>
                  <td>{formatDate(record.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {records.length === 0 && (
            <p className="admin-empty">No activity records found.</p>
          )}
        </div>
      );
    }

    if (activeSection === "categories") {
      return (
        <div className="admin-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Amharic</th>
                <th>Type</th>
                <th>Active</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id}>
                  <td>{record.name_en}</td>
                  <td>{record.name_am || "—"}</td>
                  <td>{record.type}</td>
                  <td>
                    <span className={`admin-status ${record.is_active ? "approved" : "removed"}`}>
                      {record.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>{renderActions("categories", record)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {records.length === 0 && (
            <p className="admin-empty">No categories found.</p>
          )}
        </div>
      );
    }

    if (activeSection === "users") {
      return (
        <div className="admin-table-wrap">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Location</th>
                <th>Verified</th>
                <th>Account</th>
                <th>Joined</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => {
                const role = data.roles.find(
                  (item) => item.user_id === record.id
                )?.role;

                return (
                  <tr key={record.id}>
                    <td>
                      <strong>{record.full_name || "Unnamed user"}</strong>
                      <small className="admin-subtext">{record.id}</small>
                      {role && <small className="admin-role">{role}</small>}
                    </td>

                    <td>
                      {[record.city, record.region].filter(Boolean).join(", ") || "—"}
                    </td>

                    <td>
                      <span className={`admin-status ${record.is_verified ? "approved" : "pending"}`}>
                        {record.is_verified ? "Verified" : "Not verified"}
                      </span>
                    </td>

                    <td>
                      <span className={`admin-status ${record.is_banned ? "removed" : "approved"}`}>
                        {record.is_banned ? "Suspended" : "Active"}
                      </span>

                      {record.is_banned && (
                        <div className="admin-subtext">
                          <small>Reason: {record.suspension_reason || "Not specified"}</small>
                          <small>Suspended: {formatDateTime(record.suspended_at)}</small>
                          <small>
                            Expires: {record.suspended_until
                              ? formatDateTime(record.suspended_until)
                              : "Permanent / until reactivated"}
                          </small>
                        </div>
                      )}
                    </td>

                    <td>{formatDate(record.created_at)}</td>
                    <td>{renderActions("users", record)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {records.length === 0 && (
            <p className="admin-empty">No users found.</p>
          )}
        </div>
      );
    }

    const config = TABLES[activeSection];

    if (!config) return null;

    return (
      <div className="admin-table-wrap">
        <table>
          <thead>
            <tr>
              {config.columns.map((column) => (
                <th key={column}>{column.replaceAll("_", " ")}</th>
              ))}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.id}>
                {config.columns.map((column) => (
                  <td key={column}>
                    {column === "created_at"
                      ? formatDate(record[column])
                      : column === "moderation_status"
                        ? (
                          <span className={`admin-status ${record[column]}`}>
                            {record[column] || "—"}
                          </span>
                        )
                        : readable(record[column])}
                  </td>
                ))}
                <td>{renderActions(activeSection, record)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {records.length === 0 && (
          <p className="admin-empty">No records found.</p>
        )}
      </div>
    );
  };

  // LOADING / ACCESS DENIED
  if (loading) {
    return (
      <div className="admin-loading">
        <RefreshCw className="admin-spin" size={28} />
        <p>Loading EthioMarket administration...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="admin-denied">
        <ShieldCheck size={48} />
        <h2>Administrator access required</h2>
        <p>{error || "Your account does not have administrator permission."}</p>
      </div>
    );
  }

  const activeLabel =
    SECTIONS.find((section) => section.id === activeSection)?.label || "Overview";

  // MAIN ADMIN INTERFACE
  return (
    <div className="admin-layout">
      {mobileOpen && (
        <button
          className="admin-mobile-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        />
      )}

      <aside className={`admin-sidebar ${mobileOpen ? "open" : ""}`}>
        <div className="admin-brand">
          <div className="admin-brand-icon">E</div>
          <div>
            <strong>EthioMarket</strong>
            <span>Administration</span>
          </div>
          <button
            className="admin-close-sidebar"
            onClick={() => setMobileOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <div className="admin-nav-label">MAIN MENU</div>

        <nav className="admin-nav">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={activeSection === id ? "active" : ""}
              onClick={() => {
                setActiveSection(id);
                setSearch("");
                setMobileOpen(false);
                setNotice("");
                setError("");
              }}
            >
              <Icon size={19} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-account">
            <div className="admin-account-avatar">
              {(currentUser?.email || "A").charAt(0).toUpperCase()}
            </div>
            <div>
              <strong>Administrator</strong>
              <span>{currentUser?.email}</span>
            </div>
          </div>

          <button
            className="admin-logout"
            onClick={async () => {
              await supabase.auth.signOut();
              window.location.href = "/login";
            }}
          >
            <LogOut size={17} /> Sign out
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button
              className="admin-menu-button"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={22} />
            </button>
            <div>
              <span className="admin-breadcrumb">EthioMarket / Admin</span>
              <h1>{activeLabel}</h1>
            </div>
          </div>

          <button
            className="admin-refresh"
            onClick={loadData}
            disabled={saving || loading}
          >
            <RefreshCw size={16} /> Refresh
          </button>
        </header>

        <div className="admin-content">
          {error && (
            <div className="admin-alert error">
              <XCircle size={18} />
              {error}
              <button onClick={() => setError("")}>
                <X size={16} />
              </button>
            </div>
          )}

          {notice && (
            <div className="admin-alert success">
              <CheckCircle size={18} />
              {notice}
              <button onClick={() => setNotice("")}>
                <X size={16} />
              </button>
            </div>
          )}

          {activeSection === "overview" && (
            <>
              <div className="admin-welcome">
                <div>
                  <h2>Welcome to EthioMarket</h2>
                  <p>Manage users, marketplace posts and platform activity.</p>
                </div>
                <span className="admin-live">
                  <span />Administrator access
                </span>
              </div>

              <div className="admin-stat-grid">
                {stats.map(({ label, value, icon: Icon }) => (
                  <div className="admin-stat-card" key={label}>
                    <div className="admin-stat-icon">
                      <Icon size={21} />
                    </div>
                    <div>
                      <span>{label}</span>
                      <strong>{value.toLocaleString()}</strong>
                    </div>
                  </div>
                ))}
              </div>

              <section className="admin-panel">
                <div className="admin-panel-heading">
                  <div>
                    <h3>Recent products</h3>
                    <p>Latest product posts on the marketplace</p>
                  </div>
                  <button onClick={() => setActiveSection("products")}>
                    View all
                  </button>
                </div>

                {data.products.slice(0, 5).map((product) => (
                  <div className="admin-recent-row" key={product.id}>
                    <div className="admin-recent-icon">
                      <ShoppingBag size={18} />
                    </div>
                    <div className="admin-recent-info">
                      <strong>{product.title}</strong>
                      <span>{product.city || product.region || "Location not provided"}</span>
                    </div>
                    <span className={`admin-status ${product.moderation_status}`}>
                      {product.moderation_status}
                    </span>
                  </div>
                ))}

                {data.products.length === 0 && (
                  <p className="admin-empty">No products available.</p>
                )}
              </section>

              <section className="admin-panel">
                <div className="admin-panel-heading">
                  <div>
                    <h3>Recent jobs</h3>
                    <p>Latest job posts</p>
                  </div>
                  <button onClick={() => setActiveSection("jobs")}>
                    View all
                  </button>
                </div>

                {data.jobs.slice(0, 5).map((job) => (
                  <div className="admin-recent-row" key={job.id}>
                    <div className="admin-recent-icon">
                      <BriefcaseBusiness size={18} />
                    </div>
                    <div className="admin-recent-info">
                      <strong>{job.title}</strong>
                      <span>{job.city || job.region || "Location not provided"}</span>
                    </div>
                    <span className={`admin-status ${job.moderation_status}`}>
                      {job.moderation_status}
                    </span>
                  </div>
                ))}

                {data.jobs.length === 0 && (
                  <p className="admin-empty">No jobs available.</p>
                )}
              </section>
            </>
          )}

          {activeSection !== "overview" && (
            <section className="admin-panel admin-data-panel">
              <div className="admin-panel-heading">
                <div>
                  <h3>{activeLabel}</h3>
                  <p>
                    {activeSection === "reports"
                      ? "Report management needs your reports table structure."
                      : activeSection === "photoReports"
                        ? "Review reported photo posts and remove content that violates guidelines."
                        : `Manage ${activeLabel.toLowerCase()} in your marketplace.`}
                  </p>
                </div>

                {activeSection === "categories" && (
                  <button
                    className="admin-primary-button"
                    onClick={() => setCategoryForm({
                      name_en: "",
                      name_am: "",
                      slug: "",
                      type: "product",
                      is_active: true,
                      sort_order: 0,
                    })}
                  >
                    <Plus size={17} /> Add category
                  </button>
                )}

                {activeSection === "photoReports" && (
                  <button
                    className="admin-refresh"
                    onClick={async () => {
                      setPhotoReportsPending(false);
                      const { data: reportRows, error: reportError } = await supabase
                        .from("reports")
                        .select("*, profiles!reporter_id(full_name)")
                        .not("photo_post_id", "is", null)
                        .order("created_at", { ascending: false })
                        .limit(50);
                      if (reportError) {
                        if (reportError.code === "42P01" || reportError.code === "PGRST200") {
                          setPhotoReportsPending(true);
                        } else {
                          setError(reportError.message || "Failed to load photo reports.");
                        }
                      } else {
                        setPhotoReports(reportRows || []);
                      }
                    }}
                    disabled={saving}
                  >
                    <RefreshCw size={16} /> Refresh
                  </button>
                )}
              </div>

              {activeSection === "photoReports" ? (
                <PhotoReportsSection
                  reports={photoReports}
                  pending={photoReportsPending}
                  currentUser={currentUser}
                  saving={saving}
                  setSaving={setSaving}
                  setError={setError}
                  notify={notify}
                  writeLog={writeLog}
                  setPhotoReports={setPhotoReports}
                />
              ) : activeSection === "reports" ? (
                <div className="admin-empty admin-report-message">
                  <Flag size={32} />
                  <strong>Reports section not connected yet</strong>
                  <p>
                    I need your actual reports table name and columns to connect this section safely.
                  </p>
                </div>
              ) : (
                <>
                  <div className="admin-toolbar">
                    <div className="admin-search">
                      <Search size={18} />
                      <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder={`Search ${activeLabel.toLowerCase()}...`}
                      />
                    </div>
                    <span className="admin-record-count">
                      {filteredRecords.length} records
                    </span>
                  </div>
                  {renderTable()}
                </>
              )}
            </section>
          )}
        </div>
      </main>

      {/* OFFICIAL ADMIN CHAT */}
      {chatMember && (
        <div className="admin-modal-backdrop admin-chat-backdrop">
          <div className="admin-modal admin-chat-modal">
            <div className="admin-modal-heading">
              <div className="admin-official-heading">
                <div className="admin-official-icon">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h2>{OFFICIAL_ADMIN_NAME}</h2>
                  <div className="admin-official-status">
                    <ShieldCheck size={13} />
                    Official administrator account
                  </div>
                  <p>
                    Conversation with {chatMember.full_name || "Member"}
                  </p>
                </div>
              </div>

              <button onClick={closeChat} aria-label="Close chat">
                <X size={21} />
              </button>
            </div>

            <div className="admin-chat-messages">
              {chatLoading ? (
                <p className="admin-empty">Opening conversation...</p>
              ) : messages.length === 0 ? (
                <div className="admin-empty">
                  <MessageCircle size={30} />
                  <strong>No messages yet</strong>
                  <p>Send an official message to start this conversation.</p>
                </div>
              ) : (
                messages.map((message) => {
                  const mine = message.sender_id === currentUser?.id;

                  return (
                    <div
                      key={message.id}
                      className={`admin-chat-message ${mine ? "mine" : "theirs"}`}
                    >
                      <div className="admin-chat-sender">
                        {mine ? (
                          <>
                            <ShieldCheck size={14} />
                            <strong>{OFFICIAL_ADMIN_NAME}</strong>
                            <span>Official</span>
                          </>
                        ) : (
                          <strong>{chatMember.full_name || "Member"}</strong>
                        )}
                      </div>

                      <div className="admin-chat-bubble">
                        <p>{message.body}</p>
                        <small>{formatDateTime(message.created_at)}</small>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form className="admin-chat-form" onSubmit={sendMessage}>
              <input
                value={messageText}
                onChange={(event) => setMessageText(event.target.value)}
                placeholder={`Message ${chatMember.full_name || "member"} officially...`}
                disabled={chatLoading || sendingMessage || !conversationId}
                maxLength={5000}
              />

              <button
                type="submit"
                className="admin-primary-button"
                disabled={!messageText.trim() || sendingMessage || !conversationId}
                aria-label="Send official message"
              >
                <Send size={17} />
                {sendingMessage ? "Sending..." : "Send"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* EDIT RECORD MODAL */}
      {editing && (
        <div
          className="admin-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setEditing(null);
          }}
        >
          <div className="admin-modal">
            <div className="admin-modal-heading">
              <div>
                <h2>Edit {TABLES[editing.section].title}</h2>
                <p>Update this marketplace record.</p>
              </div>
              <button onClick={() => setEditing(null)}>
                <X size={21} />
              </button>
            </div>

            <div className="admin-edit-form">
              {TABLES[editing.section].fields.map(([key, label, type, options]) => (
                <label className="admin-field" key={key}>
                  <span>{label}</span>

                  {type === "textarea" ? (
                    <textarea
                      rows={4}
                      value={editValues[key] ?? ""}
                      onChange={(event) =>
                        setEditValues((old) => ({
                          ...old,
                          [key]: event.target.value,
                        }))
                      }
                    />
                  ) : type === "select" ? (
                    <select
                      value={editValues[key] ?? ""}
                      onChange={(event) =>
                        setEditValues((old) => ({
                          ...old,
                          [key]: event.target.value,
                        }))
                      }
                    >
                      {options.map((option) => (
                        <option value={option} key={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : type === "boolean" ? (
                    <select
                      value={String(Boolean(editValues[key]))}
                      onChange={(event) =>
                        setEditValues((old) => ({
                          ...old,
                          [key]: event.target.value === "true",
                        }))
                      }
                    >
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </select>
                  ) : (
                    <input
                      type={type === "number" ? "number" : "text"}
                      value={editValues[key] ?? ""}
                      onChange={(event) =>
                        setEditValues((old) => ({
                          ...old,
                          [key]: event.target.value,
                        }))
                      }
                    />
                  )}
                </label>
              ))}
            </div>

            <div className="admin-modal-actions">
              <button
                className="admin-secondary-button"
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
              <button
                className="admin-primary-button"
                onClick={saveEdit}
                disabled={saving}
              >
                {saving ? "Saving..." : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CATEGORY MODAL */}
      {categoryForm && (
        <div
          className="admin-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCategoryForm(null);
          }}
        >
          <div className="admin-modal">
            <div className="admin-modal-heading">
              <div>
                <h2>{categoryForm.id ? "Edit category" : "Add category"}</h2>
                <p>Manage your marketplace categories.</p>
              </div>
              <button onClick={() => setCategoryForm(null)}>
                <X size={21} />
              </button>
            </div>

            <div className="admin-edit-form">
              <label className="admin-field">
                <span>English name</span>
                <input
                  value={categoryForm.name_en || ""}
                  onChange={(event) =>
                    setCategoryForm({
                      ...categoryForm,
                      name_en: event.target.value,
                    })
                  }
                />
              </label>

              <label className="admin-field">
                <span>Amharic name</span>
                <input
                  value={categoryForm.name_am || ""}
                  onChange={(event) =>
                    setCategoryForm({
                      ...categoryForm,
                      name_am: event.target.value,
                    })
                  }
                />
              </label>

              <label className="admin-field">
                <span>Slug</span>
                <input
                  value={categoryForm.slug || ""}
                  onChange={(event) =>
                    setCategoryForm({
                      ...categoryForm,
                      slug: event.target.value,
                    })
                  }
                />
              </label>

              <label className="admin-field">
                <span>Category type</span>
                <select
                  value={categoryForm.type || "product"}
                  onChange={(event) =>
                    setCategoryForm({
                      ...categoryForm,
                      type: event.target.value,
                    })
                  }
                >
                  <option value="product">Product</option>
                  <option value="work">Work</option>
                </select>
              </label>

              <label className="admin-field">
                <span>Sort order</span>
                <input
                  type="number"
                  value={categoryForm.sort_order ?? 0}
                  onChange={(event) =>
                    setCategoryForm({
                      ...categoryForm,
                      sort_order: event.target.value,
                    })
                  }
                />
              </label>

              <label className="admin-field">
                <span>Category status</span>
                <select
                  value={String(categoryForm.is_active ?? true)}
                  onChange={(event) =>
                    setCategoryForm({
                      ...categoryForm,
                      is_active: event.target.value === "true",
                    })
                  }
                >
                  <option value="true">Active</option>
                  <option value="false">Inactive</option>
                </select>
              </label>
            </div>

            <div className="admin-modal-actions">
              <button
                className="admin-secondary-button"
                onClick={() => setCategoryForm(null)}
              >
                Cancel
              </button>
              <button
                className="admin-primary-button"
                onClick={saveCategory}
                disabled={saving}
              >
                {saving ? "Saving..." : "Save category"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
