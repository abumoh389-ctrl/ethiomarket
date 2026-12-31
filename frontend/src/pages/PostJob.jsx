import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import ProductPost from "../components/posting/ProductPost";
import WorkerPost from "../components/posting/WorkerPost";
import JobPost from "../components/posting/JobPost";
import DailyJobPost from "../components/posting/DailyJobPost";

import "./PostJob.css";

export default function PostJob() {
    const [searchParams] = useSearchParams();
    const requestedType = searchParams.get("type");
    const [activeTab, setActiveTab] = useState(
        ["product", "worker", "daily-job", "job"].includes(requestedType)
            ? requestedType
            : "product"
    );

    useEffect(() => {
        if (["product", "worker", "daily-job", "job"].includes(requestedType)) {
            setActiveTab(requestedType);
        }
    }, [requestedType]);

    return (
        <div className="post-job-page">

            <div className="post-job-header">
                <h1>Create a Post</h1>
                <p>
                    Sell products, offer your services,
                    find workers, or publish job opportunities
                    on EthioMarket.
                </p>
            </div>

            <div className="post-job-tabs">

                {/* PRODUCT */}
                <button
                    type="button"
                    className={activeTab === "product" ? "active" : ""}
                    onClick={() => setActiveTab("product")}
                >
                    Sell a Product
                    <span>ምርት ይሽጡ</span>
                </button>

                {/* WORKER / SERVICE */}
                <button
                    type="button"
                    className={activeTab === "worker" ? "active" : ""}
                    onClick={() => setActiveTab("worker")}
                >
                    Offer a Service
                    <span>አገልግሎት ያቅርቡ</span>
                </button>

                {/* DAILY JOB */}
                <button
                    type="button"
                    className={activeTab === "daily-job" ? "active" : ""}
                    onClick={() => setActiveTab("daily-job")}
                >
                    Hire Workers
                    <span>ሰራተኞችን ይቅጠሩ</span>
                </button>

                {/* ORGANIZATION JOB OPPORTUNITY */}
                <button
                    type="button"
                    className={activeTab === "job" ? "active" : ""}
                    onClick={() => setActiveTab("job")}
                >
                    Publish a Job Vacancy
                    <span>የሥራ ማስታወቂያ ያውጡ</span>
                </button>

            </div>

            <div className="post-job-content">

                {activeTab === "product" && (
                    <ProductPost />
                )}

                {activeTab === "worker" && (
                    <WorkerPost />
                )}

                {activeTab === "daily-job" && (
                    <DailyJobPost />
                )}

                {activeTab === "job" && (
                    <JobPost />
                )}

            </div>

        </div>
    );
}