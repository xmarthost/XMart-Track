package site.xmarttrack.sms

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context

/** Second keep-alive path (next to the alarm): Android runs this job about every 15 minutes. */
class KeepAliveJob : JobService() {

    override fun onStartJob(params: JobParameters?): Boolean {
        if (Prefs(this).enabled) {
            try {
                GatewayService.start(this)
            } catch (_: Exception) {
            }
        }
        return false
    }

    override fun onStopJob(params: JobParameters?): Boolean = true

    companion object {
        private const val ID = 71

        fun schedule(context: Context) {
            val scheduler = context.getSystemService(JobScheduler::class.java) ?: return
            if (scheduler.getPendingJob(ID) != null) return
            val job = JobInfo.Builder(ID, ComponentName(context, KeepAliveJob::class.java))
                .setPeriodic(15 * 60_000L)
                .setPersisted(true)
                .build()
            try {
                scheduler.schedule(job)
            } catch (_: Exception) {
            }
        }

        fun cancel(context: Context) {
            context.getSystemService(JobScheduler::class.java)?.cancel(ID)
        }
    }
}
