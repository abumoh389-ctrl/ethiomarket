
exports.getProducts = async (req, res, next) => {
    try {
        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));

        const from = (page - 1) * limit;
        const to = from + limit - 1;

        let query = req.supabase
            .from("products_feed")
            .select("*", { count: "exact" });

        if (req.query.search) {
            const search = String(req.query.search).trim().slice(0, 100);

            if (search) {
                query = query.ilike("title", `%${search}%`);
            }
        }

        if (req.query.city) {
            query = query.ilike(
                "city",
                String(req.query.city).trim().slice(0, 80)
            );
        }

        if (req.query.category_id) {
            query = query.eq("category_id", req.query.category_id);
        }

        const { data, error, count } = await query
            .order("created_at", { ascending: false })
            .range(from, to);

        if (error) throw error;

        res.json({
            success: true,
            data,
            pagination: {
                page,
                limit,
                total: count || 0,
            },
        });
    } catch (error) {
        next(error);
    }
};


// GET SINGLE PRODUCT
exports.getProduct = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("products_feed")
            .select("*")
            .eq("id", req.params.id)
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Product not found.",
            });
        }

        const { data: images, error: imageError } = await req.supabase
            .from("product_images")
            .select("*")
            .eq("product_id", req.params.id)
            .order("sort_order", { ascending: true });

        if (imageError) throw imageError;

        res.json({
            success: true,
            data: {
                ...data,
                images: images || [],
            },
        });
    } catch (error) {
        next(error);
    }
};


// CREATE PRODUCT
exports.createProduct = async (req, res, next) => {
    try {
        const {
            category_id,
            title,
            description,
            condition,
            price_etb,
            price_negotiable,
            region,
            zone,
            city,
            area,
        } = req.body;

        if (
            !title?.trim() ||
            !description?.trim() ||
            !condition ||
            price_etb === undefined ||
            price_etb === null ||
            !region?.trim() ||
            !city?.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Required product information is missing.",
            });
        }

        const cleanTitle = String(title).trim();
        const cleanDescription = String(description).trim();
        const cleanRegion = String(region).trim();
        const cleanCity = String(city).trim();
        const cleanZone = zone ? String(zone).trim() : null;
        const cleanArea = area ? String(area).trim() : null;

        const price = Number(price_etb);

        if (!Number.isFinite(price) || price < 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid product price.",
            });
        }

        if (
            cleanTitle.length < 3 ||
            cleanTitle.length > 120 ||
            cleanDescription.length < 10 ||
            cleanDescription.length > 4000 ||
            cleanRegion.length > 80 ||
            cleanCity.length > 80 ||
            (cleanZone && cleanZone.length > 80) ||
            (cleanArea && cleanArea.length > 120)
        ) {
            return res.status(400).json({
                success: false,
                message: "Some product information exceeds the allowed length.",
            });
        }

        const { data, error } = await req.supabase
            .from("products")
            .insert({
                seller_id: req.user.id,
                category_id: category_id || null,
                title: cleanTitle,
                description: cleanDescription,
                condition,
                price_etb: price,
                price_negotiable: Boolean(price_negotiable),
                region: cleanRegion,
                zone: cleanZone,
                city: cleanCity,
                area: cleanArea,
                availability: "active",
                moderation_status: "approved",
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: "Product submitted for review.",
            data,
        });
    } catch (error) {
        next(error);
    }
};


// UPDATE PRODUCT
exports.updateProduct = async (req, res, next) => {
    try {
        const allowed = [
            "category_id",
            "title",
            "description",
            "condition",
            "price_etb",
            "price_negotiable",
            "region",
            "zone",
            "city",
            "area",
            "availability",
        ];

        const updates = {};

        for (const key of allowed) {
            if (Object.prototype.hasOwnProperty.call(req.body, key)) {
                updates[key] = req.body[key];
            }
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid product fields provided.",
            });
        }

        // Validate availability
        const allowedAvailability = ["active", "paused", "sold"];

        if (
            updates.availability !== undefined &&
            !allowedAvailability.includes(updates.availability)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid availability value. Use active, paused, or sold.",
            });
        }

        // Validate price
        if (updates.price_etb !== undefined) {
            const price = Number(updates.price_etb);

            if (!Number.isFinite(price) || price < 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid product price.",
                });
            }

            updates.price_etb = price;
        }

        // Validate and clean text fields
        const textLimits = {
            title: 120,
            description: 4000,
            region: 80,
            zone: 80,
            city: 80,
            area: 120,
        };

        for (const [key, maxLength] of Object.entries(textLimits)) {
            if (updates[key] !== undefined && updates[key] !== null) {
                if (typeof updates[key] !== "string") {
                    return res.status(400).json({
                        success: false,
                        message: `Invalid ${key}.`,
                    });
                }

                updates[key] = updates[key].trim();

                if (updates[key].length > maxLength) {
                    return res.status(400).json({
                        success: false,
                        message: `${key} is too long.`,
                    });
                }

                if (
                    (key === "title" && updates[key].length < 3) ||
                    (key === "description" && updates[key].length < 10) ||
                    (["region", "city"].includes(key) && !updates[key])
                ) {
                    return res.status(400).json({
                        success: false,
                        message: `Invalid ${key}.`,
                    });
                }
            }
        }

        // Publishing edits remain publicly approved. Only admins can hide/remove it.
        updates.moderation_status = "approved";
        updates.updated_at = new Date().toISOString();

        const { data, error } = await req.supabase
            .from("products")
            .update(updates)
            .eq("id", req.params.id)
            .eq("seller_id", req.user.id)
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Product not found or not yours.",
            });
        }

        res.json({
            success: true,
            message: "Product updated and submitted for review.",
            data,
        });
    } catch (error) {
        next(error);
    }
};
