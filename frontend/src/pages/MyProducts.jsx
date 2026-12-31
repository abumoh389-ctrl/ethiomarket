
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    Plus,
    Package,
    ImageOff,
    Search,
    Pencil,
    Trash2,
    X,
    MapPin,
    RefreshCw,
    Clock,
    CheckCircle,
    ShoppingBag,
} from "lucide-react";

import { supabase, getSignedImage } from "../services/supabase";
import useAuth from "../hooks/useAuth";
import "./MyProducts.css";

export default function MyProducts() {
    const { user } = useAuth();

    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [search, setSearch] = useState("");

    const [editingProduct, setEditingProduct] = useState(null);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState(null);

    const [form, setForm] = useState({
        title: "",
        price_etb: "",
        description: "",
        city: "",
        region: "",
        condition: "",
        availability: "active",
        price_negotiable: false,
    });

    // =========================================
    // LOAD PRODUCTS AND IMAGES
    // =========================================

    async function loadProducts(showRefresh = false) {
        if (!user?.id) {
            setProducts([]);
            setLoading(false);
            setRefreshing(false);
            return;
        }

        if (showRefresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }

        setError("");

        try {
            const { data, error } = await supabase
                .from("products_feed")
                .select("*")
                .eq("seller_id", user.id)
                .order("created_at", { ascending: false });

            if (error) throw error;

            const result = await Promise.all(
                (data || []).map(async (product) => {
                    // Get product images
                    const images = Array.isArray(product.images)
                        ? [...product.images].sort(
                            (a, b) =>
                                (a.display_order ?? 0) -
                                (b.display_order ?? 0)
                        )
                        : [];

                    // Find the first available image path
                    const imagePath =
                        images[0]?.image_url ||
                        product.cover_image ||
                        product.image_url ||
                        null;

                    let imageUrl = null;

                    if (imagePath) {
                        try {
                            imageUrl = await getSignedImage(
                                "product-images",
                                imagePath
                            );

                            if (!imageUrl) {
                                console.warn(
                                    "Could not generate image URL:",
                                    product.id,
                                    imagePath
                                );
                            }
                        } catch (imageError) {
                            console.error(
                                "Image loading error:",
                                product.id,
                                imageError
                            );
                        }
                    }

                    return {
                        ...product,
                        imageUrl,
                    };
                })
            );

            setProducts(result);
        } catch (err) {
            console.error("Load products error:", err);
            setError(err.message || "Could not load your products.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }

    useEffect(() => {
        loadProducts();

        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]);

    // =========================================
    // SEARCH PRODUCTS
    // =========================================

    const filteredProducts = products.filter((product) => {
        const term = search.toLowerCase().trim();

        if (!term) return true;

        return (
            product.title?.toLowerCase().includes(term) ||
            product.city?.toLowerCase().includes(term) ||
            product.region?.toLowerCase().includes(term)
        );
    });

    // =========================================
    // PRODUCT COUNTS
    // =========================================

    const totalProducts = products.length;

    const pendingCount = products.filter(
        (product) =>
            (product.moderation_status || "").toLowerCase() === "pending"
    ).length;

    const activeCount = products.filter(
        (product) =>
            (product.availability || "active").toLowerCase() === "active" &&
            (
                !product.moderation_status ||
                product.moderation_status.toLowerCase() === "approved"
            )
    ).length;

    // =========================================
    // OPEN EDIT FORM
    // =========================================

    function openEdit(product) {
        setEditingProduct(product);

        setForm({
            title: product.title || "",
            price_etb: product.price_etb ?? "",
            description: product.description || "",
            city: product.city || "",
            region: product.region || "",
            condition: product.condition || "",
            availability: product.availability || "active",
            price_negotiable: Boolean(product.price_negotiable),
        });

        setError("");
        setSuccess("");
    }

    function closeEdit() {
        if (!saving) {
            setEditingProduct(null);
        }
    }

    function handleFormChange(event) {
        const { name, value, type, checked } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: type === "checkbox" ? checked : value,
        }));
    }

    // =========================================
    // SAVE PRODUCT
    // =========================================

    async function saveProduct(event) {
        event.preventDefault();

        if (!editingProduct || !user?.id) return;

        const price = Number(form.price_etb);

        if (!form.title.trim()) {
            setError("Product title is required.");
            return;
        }

        if (!Number.isFinite(price) || price < 0) {
            setError("Enter a valid product price.");
            return;
        }

        setSaving(true);
        setError("");
        setSuccess("");

        try {
            const updates = {
                title: form.title.trim(),
                price_etb: price,
                description: form.description.trim(),
                city: form.city.trim(),
                region: form.region.trim(),
                condition: form.condition,
                availability: form.availability,
                price_negotiable: form.price_negotiable,
            };

            const { error } = await supabase
                .from("products")
                .update(updates)
                .eq("id", editingProduct.id)
                .eq("seller_id", user.id);

            if (error) throw error;

            setEditingProduct(null);
            setSuccess("Product updated successfully.");

            await loadProducts(true);
        } catch (err) {
            console.error("Save product error:", err);
            setError(err.message || "Could not update product.");
        } finally {
            setSaving(false);
        }
    }

    // =========================================
    // DELETE PRODUCT
    // =========================================

    async function deleteProduct(product) {
        if (!user?.id || deletingId) return;

        const confirmed = window.confirm(
            `Delete "${product.title}"? This cannot be undone.`
        );

        if (!confirmed) return;

        setDeletingId(product.id);
        setError("");
        setSuccess("");

        try {
            // Get all product image paths
            const { data: imageRows, error: imageError } = await supabase
                .from("product_images")
                .select("image_url")
                .eq("product_id", product.id);

            if (imageError) throw imageError;

            const imagePaths = [
                product.cover_image,
                ...(imageRows || []).map((image) => image.image_url),
            ].filter(Boolean);

            // Delete product record
            const { error: deleteError } = await supabase
                .from("products")
                .delete()
                .eq("id", product.id)
                .eq("seller_id", user.id);

            if (deleteError) throw deleteError;

            // Remove image files from storage
            if (imagePaths.length > 0) {
                const storagePaths = [
                    ...new Set(
                        imagePaths.filter(
                            (path) =>
                                typeof path === "string" &&
                                !path.startsWith("http://") &&
                                !path.startsWith("https://")
                        )
                    ),
                ];

                if (storagePaths.length > 0) {
                    const { error: storageError } = await supabase.storage
                        .from("product-images")
                        .remove(storagePaths);

                    if (storageError) {
                        console.error(
                            "Image cleanup error:",
                            storageError
                        );
                    }
                }
            }

            setProducts((previous) =>
                previous.filter((item) => item.id !== product.id)
            );

            setSuccess("Product deleted successfully.");
        } catch (err) {
            console.error("Delete product error:", err);
            setError(err.message || "Could not delete product.");
        } finally {
            setDeletingId(null);
        }
    }

    // =========================================
    // PRODUCT STATUS
    // =========================================

    function getProductStatus(product) {
        const moderation = (
            product.moderation_status || ""
        ).toLowerCase();

        const availability = (
            product.availability || "active"
        ).toLowerCase();

        if (moderation === "pending") {
            return {
                label: "Waiting for approval",
                className: "waiting",
                icon: Clock,
            };
        }

        if (moderation === "rejected") {
            return {
                label: "Rejected",
                className: "rejected",
                icon: X,
            };
        }

        if (availability === "sold") {
            return {
                label: "Sold",
                className: "sold",
                icon: ShoppingBag,
            };
        }

        if (availability === "paused") {
            return {
                label: "Paused",
                className: "paused",
                icon: Clock,
            };
        }

        return {
            label: "Active",
            className: "active",
            icon: CheckCircle,
        };
    }

    // =========================================
    // LOADING
    // =========================================

    if (loading) {
        return (
            <div className="my-products-message">
                <div className="my-products-spinner" />
                <p>Loading products...</p>
            </div>
        );
    }

    // =========================================
    // LOGIN REQUIRED
    // =========================================

    if (!user) {
        return (
            <div className="my-products-message">
                <Package size={38} />
                <h2>Please log in</h2>
                <p>Log in to manage your products.</p>

                <Link to="/login" className="my-products-primary">
                    Login
                </Link>
            </div>
        );
    }

    // =========================================
    // MAIN PAGE
    // =========================================

    return (
        <main className="my-products-page">

            {/* Header */}
            <header className="my-products-header">
                <div>
                    <h1>My Products</h1>
                    <p>Manage your products.</p>
                </div>

                <div className="my-products-header-actions">
                    <button
                        type="button"
                        className="my-products-refresh"
                        onClick={() => loadProducts(true)}
                        disabled={refreshing}
                        title="Refresh"
                    >
                        <RefreshCw
                            size={17}
                            className={refreshing ? "spinning" : ""}
                        />
                    </button>

                    <Link
                        to="/post-job?type=product"
                        className="my-products-primary"
                    >
                        <Plus size={17} />
                        Add Product
                    </Link>
                </div>
            </header>

            {/* Messages */}
            {error && (
                <div className="my-products-alert error">
                    {error}

                    <button
                        type="button"
                        onClick={() => setError("")}
                        aria-label="Close error"
                    >
                        <X size={16} />
                    </button>
                </div>
            )}

            {success && (
                <div className="my-products-alert success">
                    <CheckCircle size={17} />
                    {success}

                    <button
                        type="button"
                        onClick={() => setSuccess("")}
                        aria-label="Close message"
                    >
                        <X size={16} />
                    </button>
                </div>
            )}

            {/* Product Summary */}
            <section className="my-products-summary">
                <div className="my-products-summary-icon">
                    <Package size={22} />
                </div>

                <div>
                    <span>All Products</span>
                    <strong>{totalProducts}</strong>
                </div>

                <div className="my-products-summary-extra">
                    <span>{activeCount} active</span>
                    <span>{pendingCount} waiting</span>
                </div>
            </section>

            {/* Search */}
            <section className="my-products-toolbar">
                <div className="my-products-search">
                    <Search size={18} />

                    <input
                        type="search"
                        placeholder="Search your products..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />

                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch("")}
                            aria-label="Clear search"
                        >
                            <X size={16} />
                        </button>
                    )}
                </div>

                <span className="my-products-result-count">
                    {filteredProducts.length} of {totalProducts} products
                </span>
            </section>

            {/* Empty Account */}
            {products.length === 0 && (
                <div className="my-products-empty">
                    <Package size={38} />
                    <h2>No products yet</h2>
                    <p>Add your first product to start selling.</p>

                    <Link
                        to="/post-job?type=product"
                        className="my-products-primary"
                    >
                        <Plus size={17} />
                        Add Product
                    </Link>
                </div>
            )}

            {/* No Search Results */}
            {products.length > 0 && filteredProducts.length === 0 && (
                <div className="my-products-empty">
                    <Search size={34} />
                    <h2>No products found</h2>
                    <p>Try another search.</p>
                </div>
            )}

            {/* Products Grid */}
            <section className="my-products-grid">
                {filteredProducts.map((product) => {
                    const status = getProductStatus(product);
                    const StatusIcon = status.icon;

                    return (
                        <article
                            className="my-product-card"
                            key={product.id}
                        >
                            {/* Product Image */}
                            <div className="my-product-image-wrap">
                                <Link
                                    to={`/products/${product.id}`}
                                    className="my-product-image"
                                >
                                    {product.imageUrl ? (
                                        <img
                                            src={product.imageUrl}
                                            alt={product.title || "Product"}
                                            loading="lazy"
                                            onError={(event) => {
                                                console.error(
                                                    "Image failed to display:",
                                                    product.id,
                                                    product.imageUrl
                                                );

                                                event.currentTarget.style.display =
                                                    "none";
                                            }}
                                        />
                                    ) : (
                                        <div className="my-product-no-image">
                                            <ImageOff size={32} />
                                            <span>No image</span>
                                        </div>
                                    )}
                                </Link>

                                <span
                                    className={`my-product-status ${status.className}`}
                                >
                                    <StatusIcon size={13} />
                                    {status.label}
                                </span>
                            </div>

                            {/* Product Information */}
                            <div className="my-product-info">
                                <h3>{product.title}</h3>

                                <strong className="my-product-price">
                                    {Number(
                                        product.price_etb || 0
                                    ).toLocaleString("en-ET")} ETB
                                </strong>

                                <p className="my-product-location">
                                    <MapPin size={14} />

                                    {[
                                        product.city,
                                        product.region,
                                    ]
                                        .filter(Boolean)
                                        .join(", ") || "Ethiopia"}
                                </p>

                                {/* Actions */}
                                <div className="my-product-actions">
                                    <button
                                        type="button"
                                        className="my-product-edit"
                                        onClick={() => openEdit(product)}
                                    >
                                        <Pencil size={15} />
                                        Edit
                                    </button>

                                    <button
                                        type="button"
                                        className="my-product-delete"
                                        onClick={() => deleteProduct(product)}
                                        disabled={deletingId === product.id}
                                    >
                                        <Trash2 size={15} />

                                        {deletingId === product.id
                                            ? "Deleting..."
                                            : "Delete"}
                                    </button>
                                </div>

                                <Link
                                    to={`/products/${product.id}`}
                                    className="my-product-view"
                                >
                                    View Product
                                </Link>
                            </div>
                        </article>
                    );
                })}
            </section>

            {/* =====================================
                EDIT PRODUCT MODAL
            ===================================== */}

            {editingProduct && (
                <div
                    className="my-product-modal-overlay"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) {
                            closeEdit();
                        }
                    }}
                >
                    <section
                        className="my-product-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="edit-product-title"
                    >
                        <div className="my-product-modal-header">
                            <div>
                                <span>PRODUCT</span>
                                <h2 id="edit-product-title">
                                    Edit Product
                                </h2>
                            </div>

                            <button
                                type="button"
                                onClick={closeEdit}
                                disabled={saving}
                                aria-label="Close"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={saveProduct}>
                            <label>
                                Product title

                                <input
                                    name="title"
                                    value={form.title}
                                    onChange={handleFormChange}
                                    required
                                    maxLength={120}
                                />
                            </label>

                            <label>
                                Price (ETB)

                                <input
                                    name="price_etb"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={form.price_etb}
                                    onChange={handleFormChange}
                                    required
                                />
                            </label>

                            <label>
                                Description

                                <textarea
                                    name="description"
                                    value={form.description}
                                    onChange={handleFormChange}
                                    rows={4}
                                />
                            </label>

                            <div className="my-product-form-row">
                                <label>
                                    City

                                    <input
                                        name="city"
                                        value={form.city}
                                        onChange={handleFormChange}
                                    />
                                </label>

                                <label>
                                    Region

                                    <input
                                        name="region"
                                        value={form.region}
                                        onChange={handleFormChange}
                                    />
                                </label>
                            </div>

                            <div className="my-product-form-row">
                                <label>
                                    Condition

                                    <select
                                        name="condition"
                                        value={form.condition}
                                        onChange={handleFormChange}
                                    >
                                        <option value="">Select</option>
                                        <option value="New">New</option>
                                        <option value="Used">Used</option>
                                    </select>
                                </label>

                                <label>
                                    Availability

                                    <select
                                        name="availability"
                                        value={form.availability}
                                        onChange={handleFormChange}
                                    >
                                        <option value="active">Active</option>
                                        <option value="paused">Paused</option>
                                        <option value="sold">Sold</option>
                                    </select>
                                </label>
                            </div>

                            <label className="my-product-checkbox">
                                <input
                                    type="checkbox"
                                    name="price_negotiable"
                                    checked={form.price_negotiable}
                                    onChange={handleFormChange}
                                />

                                Price is negotiable
                            </label>

                            <div className="my-product-modal-actions">
                                <button
                                    type="button"
                                    className="my-product-cancel"
                                    onClick={closeEdit}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="my-products-primary"
                                    disabled={saving}
                                >
                                    {saving
                                        ? "Saving..."
                                        : "Save Changes"}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
        </main>
    );
}
