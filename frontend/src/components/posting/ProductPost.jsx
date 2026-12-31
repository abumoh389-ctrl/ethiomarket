
import "./ProductPost.css";
import { supabase } from "../../services/supabase";
import { useEffect, useMemo, useState } from "react";
import useAuth from "../../hooks/useAuth";
import { getAttributeSchema, normaliseCategorySlug } from "../../lib/productAttributes";

const MAX_IMAGES = 10;
const MAX_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
];

const INITIAL_FORM = {
    title: "",
    description: "",
    price_etb: "",
    condition: "used",
    delivery_option: "pickup",
    contact_phone: "",
    category_id: "",
    region: "",
    city: "",
    price_negotiable: false,
};

export default function ProductPost() {
    const { user } = useAuth();

    const [form, setForm] = useState(INITIAL_FORM);
    const [images, setImages] = useState([]);
    const [previews, setPreviews] = useState([]);
    const [categories, setCategories] = useState([]);
    const [attrValues, setAttrValues] = useState({});

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // Load product categories
    useEffect(() => {
        supabase
            .from("categories")
            .select("id, name, slug")
            .eq("type", "product")
            .order("sort_order")
            .limit(50)
            .then(({ data }) => setCategories(data || []))
            .catch(() => {});
    }, []);

    // Derive dynamic attribute schema for selected category
    const selectedSchema = useMemo(() => {
        if (!form.category_id) return [];
        const cat = categories.find(c => c.id === form.category_id);
        if (!cat) return [];
        return getAttributeSchema(normaliseCategorySlug(cat.slug || cat.name || ""));
    }, [form.category_id, categories]);

    // IMAGE PREVIEWS
    useEffect(() => {
        const urls = images.map((file) =>
            URL.createObjectURL(file)
        );

        setPreviews(urls);

        return () => {
            urls.forEach((url) =>
                URL.revokeObjectURL(url)
            );
        };
    }, [images]);

    // UPDATE FORM
    function update(name, value) {
        setForm((previous) => ({
            ...previous,
            [name]: value,
        }));
    }

    // SELECT PRODUCT IMAGES
    function handleImages(event) {
        const selected = Array.from(
            event.target.files || []
        );

        setError("");
        setSuccess("");

        if (images.length + selected.length > MAX_IMAGES) {
            setError(
                `You can upload a maximum of ${MAX_IMAGES} images.`
            );

            event.target.value = "";
            return;
        }

        for (const file of selected) {
            if (!ALLOWED_TYPES.includes(file.type)) {
                setError(
                    "Only JPG, PNG, and WebP images are allowed."
                );

                event.target.value = "";
                return;
            }

            if (file.size > MAX_SIZE) {
                setError(
                    "Each image must be smaller than 5 MB."
                );

                event.target.value = "";
                return;
            }
        }

        setImages((previous) => [
            ...previous,
            ...selected,
        ]);

        event.target.value = "";
    }

    // REMOVE SELECTED IMAGE
    function removeImage(index) {
        setImages((previous) =>
            previous.filter((_, i) => i !== index)
        );
    }

    // UPLOAD IMAGES TO SUPABASE STORAGE
    async function uploadImages(productId) {
        const uploaded = [];

        for (let i = 0; i < images.length; i++) {
            const file = images[i];

            const extension =
                file.name.split(".").pop()?.toLowerCase() || "jpg";

            const path = `${user.id}/${productId}/${crypto.randomUUID()}.${extension}`;

            const { error: uploadError } = await supabase.storage
                .from("product-images")
                .upload(path, file, {
                    contentType: file.type,
                    upsert: false,
                });

            if (uploadError) {
                throw uploadError;
            }

            uploaded.push({
                product_id: productId,
                image_url: path,
                display_order: i,
            });
        }

        if (uploaded.length > 0) {
            const { error: imageError } = await supabase
                .from("product_images")
                .insert(uploaded);

            if (imageError) {
                throw imageError;
            }
        }
    }

    // PUBLISH PRODUCT
    async function handleSubmit(event) {
        event.preventDefault();

        setError("");
        setSuccess("");

        if (!user) {
            setError(
                "Please log in before posting a product."
            );
            return;
        }

        if (form.title.trim().length < 3) {
            setError(
                "Product title must contain at least 3 characters."
            );
            return;
        }

        if (!form.description.trim()) {
            setError(
                "Please enter a product description."
            );
            return;
        }

        const price = Number(form.price_etb);

        if (!Number.isFinite(price) || price <= 0) {
            setError("Enter a valid product price.");
            return;
        }

        if (images.length === 0) {
            setError(
                "Please upload at least one product image."
            );
            return;
        }

        setLoading(true);

        try {
            // CHECK CURRENT AUTHENTICATED USER
            const {
                data: { user: authenticatedUser },
                error: authError,
            } = await supabase.auth.getUser();

            if (authError) {
                throw authError;
            }

            if (!authenticatedUser) {
                throw new Error(
                    "Your login session has expired. Please log in again."
                );
            }

            // CHECK ACTIVE MEMBERSHIP
            const {
                data: isActiveMember,
                error: membershipError,
            } = await supabase.rpc("is_active_member");

            if (membershipError) {
                throw membershipError;
            }

            if (isActiveMember !== true) {
                throw new Error(
                    "Your account is not an active member. Please check your profile."
                );
            }

            // PRODUCT DATA
            const productData = {
                seller_id: authenticatedUser.id,

                title: form.title.trim(),
                description: form.description.trim(),

                price_etb: price,
                condition: form.condition,

                delivery_option: form.delivery_option,

                contact_phone:
                    form.contact_phone.trim() || null,

                availability: "active",

                // MUST MATCH THE DATABASE RLS POLICY
                moderation_status: "approved",

                // Extended fields (graceful if column missing)
                category_id: form.category_id || null,
                city: form.city.trim() || null,
                region: form.region.trim() || null,
                price_negotiable: form.price_negotiable,
                attributes: Object.keys(attrValues).filter(k => attrValues[k]).length > 0
                    ? JSON.stringify(
                        Object.fromEntries(
                            Object.entries(attrValues).filter(([, v]) => v !== "")
                        )
                      )
                    : null,
            };

            // INSERT PRODUCT INFORMATION
            let { data: product, error: productError } = await supabase
                .from("products")
                .insert(productData)
                .select("id")
                .single();

            // Retry without extended fields if any column is missing
            if (productError?.code === "42703" || productError?.message?.includes("column")) {
                const baseData = {
                    seller_id: productData.seller_id,
                    title: productData.title,
                    description: productData.description,
                    price_etb: productData.price_etb,
                    condition: productData.condition,
                    delivery_option: productData.delivery_option,
                    contact_phone: productData.contact_phone,
                    availability: productData.availability,
                    moderation_status: productData.moderation_status,
                };
                ({ data: product, error: productError } = await supabase
                    .from("products")
                    .insert(baseData)
                    .select("id")
                    .single());
            }

            if (productError) {
                throw productError;
            }

            // UPLOAD PRODUCT IMAGES
            await uploadImages(product.id);

            setSuccess(
                "Product published successfully! It is now available in the marketplace."
            );

            // RESET FORM
            setForm({ ...INITIAL_FORM });
            setImages([]);
            setAttrValues({});

        } catch (err) {
            console.error(
                "Product publishing error:",
                err
            );

            setError(
                err.message ||
                "Unable to publish product. Please try again."
            );
        } finally {
            setLoading(false);
        }
    }

    // UI
    return (
        <form
            onSubmit={handleSubmit}
            className="posting-form"
        >
            <h2>Sell a Product</h2>

            <p>
                Sell your products on EthioMarket.
            </p>

            {error && (
                <div className="error-message">
                    {error}
                </div>
            )}

            {success && (
                <div className="success-message">
                    {success}
                </div>
            )}


            {/* CATEGORY */}
            <label>Category</label>
            <select
                value={form.category_id}
                onChange={(event) => {
                    update('category_id', event.target.value);
                    setAttrValues({});
                }}
            >
                <option value=''>Select a category (optional)</option>
                {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                ))}
            </select>

            {/* PRODUCT TITLE */}
            <label>Product title *</label>

            <input
                type="text"
                value={form.title}
                onChange={(event) =>
                    update("title", event.target.value)
                }
                placeholder="Enter product name"
                minLength={3}
                required
            />

            {/* DESCRIPTION */}
            <label>Description *</label>

            <textarea
                value={form.description}
                onChange={(event) =>
                    update("description", event.target.value)
                }
                placeholder="Describe your product"
                required
            />


            {/* DYNAMIC CATEGORY ATTRIBUTES */}
            {selectedSchema.length > 0 && (
                <div className='product-attributes-section'>
                    <label><strong>Product details</strong> <small>(optional)</small></label>
                    {selectedSchema.map((attr) => (
                        <label key={attr.key}>
                            {attr.label}{attr.unit ? ` (${attr.unit})` : ''}
                            <input
                                type='text'
                                value={attrValues[attr.key] || ''}
                                onChange={(event) =>
                                    setAttrValues((v) => ({ ...v, [attr.key]: event.target.value }))
                                }
                                placeholder={`Enter ${attr.label.toLowerCase()}`}
                            />
                        </label>
                    ))}
                </div>
            )}

            {/* PRICE */}
            <label>Price (ETB) *</label>

            <input
                type="number"
                min="0.01"
                step="0.01"
                value={form.price_etb}
                onChange={(event) =>
                    update("price_etb", event.target.value)
                }
                placeholder="Enter price"
                required
            />


            {/* NEGOTIABLE */}
            <label className='checkbox-label'>
                <input
                    type='checkbox'
                    checked={form.price_negotiable}
                    onChange={(event) =>
                        update('price_negotiable', event.target.checked)
                    }
                />
                Price is negotiable
            </label>

            {/* CONDITION */}
            <label>Condition *</label>

            <select
                value={form.condition}
                onChange={(event) =>
                    update("condition", event.target.value)
                }
            >
                <option value="new">New</option>
                <option value="used">Used</option>
                <option value="refurbished">
                    Refurbished
                </option>
            </select>

            {/* DELIVERY */}
            <label>Delivery option</label>

            <select
                value={form.delivery_option}
                onChange={(event) =>
                    update(
                        "delivery_option",
                        event.target.value
                    )
                }
            >
                <option value="pickup">Pickup</option>
                <option value="delivery">Delivery</option>
                <option value="both">
                    Pickup and delivery
                </option>
            </select>


            {/* CITY */}
            <label>City</label>
            <input
                type='text'
                value={form.city}
                onChange={(event) => update('city', event.target.value)}
                placeholder='e.g. Addis Ababa'
            />

            {/* REGION */}
            <label>Region</label>
            <input
                type='text'
                value={form.region}
                onChange={(event) => update('region', event.target.value)}
                placeholder='e.g. Addis Ababa'
            />

            {/* OPTIONAL PHONE NUMBER */}
            <label>Contact phone number (Optional)</label>

            <input
                type="tel"
                value={form.contact_phone}
                onChange={(event) =>
                    update("contact_phone", event.target.value)
                }
                placeholder="Enter your phone number"
                autoComplete="tel"
            />

            {/* PRODUCT IMAGES */}
            <label>
                Product images (maximum 10) *
            </label>

            <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleImages}
            />

            {/* IMAGE PREVIEWS */}
            <div className="image-preview-grid">
                {previews.map((preview, index) => (
                    <div key={`${preview}-${index}`}>
                        <img
                            src={preview}
                            alt={`Product preview ${index + 1}`}
                            width="100"
                        />

                        <button
                            type="button"
                            onClick={() => removeImage(index)}
                            disabled={loading}
                        >
                            Remove
                        </button>
                    </div>
                ))}
            </div>

            {/* PUBLISH */}
            <button
                type="submit"
                disabled={loading}
            >
                {loading
                    ? "Publishing..."
                    : "Publish Product"}
            </button>
        </form>
    );
}
