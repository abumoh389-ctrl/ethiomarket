
exports.getOffers = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("job_offers")
            .select("*")
            .eq("job_id", req.params.jobId)
            .order("created_at", { ascending: false });

        if (error) throw error;

        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

exports.createOffer = async (req, res, next) => {
    try {
        const {
            price_etb,
            price_unit,
            message,
            estimated_time,
            available_from,
        } = req.body;

        const price = Number(price_etb);

        if (!Number.isFinite(price) || price <= 0 || !price_unit) {
            return res.status(400).json({
                success: false,
                message: "A valid price and price unit are required.",
            });
        }

        const { data: job, error: jobError } = await req.supabase
            .from("jobs")
            .select("id, poster_id, job_status, moderation_status")
            .eq("id", req.params.jobId)
            .maybeSingle();

        if (jobError) throw jobError;

        if (!job || job.job_status !== "open" ||
            job.moderation_status !== "approved") {
            return res.status(404).json({
                success: false,
                message: "This job is not accepting offers.",
            });
        }

        if (job.poster_id === req.user.id) {
            return res.status(400).json({
                success: false,
                message: "You cannot make an offer on your own job.",
            });
        }

        const { data, error } = await req.supabase
            .from("job_offers")
            .insert({
                job_id: req.params.jobId,
                worker_id: req.user.id,
                price_etb: price,
                price_unit,
                message: message || null,
                estimated_time: estimated_time || null,
                available_from: available_from || null,
                status: "pending",
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: "Offer submitted.",
            data,
        });
    } catch (error) {
        next(error);
    }
};

exports.updateOffer = async (req, res, next) => {
    try {
        const allowed = [
            "status",
            "price_etb",
            "price_unit",
            "message",
            "estimated_time",
            "available_from",
        ];

        const updates = {};

        for (const key of allowed) {
            if (Object.prototype.hasOwnProperty.call(req.body, key)) {
                updates[key] = req.body[key];
            }
        }

        if (!Object.keys(updates).length) {
            return res.status(400).json({
                success: false,
                message: "No valid offer fields provided.",
            });
        }

        updates.updated_at = new Date().toISOString();

        const { data, error } = await req.supabase
            .from("job_offers")
            .update(updates)
            .eq("id", req.params.id)
            .eq("worker_id", req.user.id)
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Offer not found or not yours.",
            });
        }

        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
};
